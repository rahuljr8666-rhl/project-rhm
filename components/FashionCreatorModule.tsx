import React, { useState, useEffect, useRef } from 'react';
import { Chat, Part } from '@google/genai';
import { Send, User, Bot, Pencil, Square, Circle, Undo, Palette, Trash2, X, Save, Wand2, Pocket, UploadCloud, CheckCircle, Layers, Edit3, ClipboardList, FolderOpen, FileText, ArrowLeft } from 'lucide-react';
import Button from './common/Button';
import { startFashionChat, generateImageFromPrompt, editImageWithPrompt, fileToGenerativePart, editImageWithMultipleInputs, generateEmbroideryWithMask, base64ToGenerativePart } from '../services/geminiService';
import Spinner from './common/Spinner';
import DesignCanvas from './common/DesignCanvas';
import FileInput from '../FileInput';
import DownloadButton from './common/DownloadButton';
import { ModuleProps, Page } from '../types';
import ErrorDisplay from './common/ErrorDisplay';

interface Message {
  id: string;
  sender: 'user' | 'ai';
  text: string;
  image?: string; // data URI
  isLoadingImage?: boolean;
}

const SAVE_KEY = 'fashionCreatorDesign';

const FashionCreatorModule: React.FC<ModuleProps> = ({ onNavigate }) => {
  const [chatSession, setChatSession] = useState<Chat | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputValue, setInputValue] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string>('');
  const [retryAction, setRetryAction] = useState<(() => void) | null>(null);
  const [latestImage, setLatestImage] = useState<{ messageId: string; data: string; mimeType: string } | null>(null);
  
  const [isEditing, setIsEditing] = useState<boolean>(false);
  const [imageToEdit, setImageToEdit] = useState<{messageId: string; src: string} | null>(null);

  const [isEmbroideryModalOpen, setIsEmbroideryModalOpen] = useState(false);
  const [embroideryPrompt, setEmbroideryPrompt] = useState('');
  const [embroideryPlacement, setEmbroideryPlacement] = useState('yoke');
  const [customEmbroideryPlacement, setCustomEmbroideryPlacement] = useState('');
  const [embroideryFile, setEmbroideryFile] = useState<File | null>(null);
  const [embroiderySize, setEmbroiderySize] = useState('');
  const [embroideryOutline, setEmbroideryOutline] = useState('');
  const embroideryPlacements = ['yoke', 'cuff', 'hem', 'pant hem', 'side seam', 'pocket', 'waistband', 'chest', 'back', 'collar', 'placket', 'all-over', 'Border', 'Manual Placement...', 'Custom...'];

  const [isManualPlacement, setIsManualPlacement] = useState(false);
  const [manualEmbroideryArgs, setManualEmbroideryArgs] = useState<{ prompt: string; file: File | null; size: string } | null>(null);

  const [isPocketModalOpen, setIsPocketModalOpen] = useState(false);
  const [pocketStyle, setPocketStyle] = useState('');
  const [pocketPlacement, setPocketPlacement] = useState('left chest');
  const [pocketDetails, setPocketDetails] = useState('');
  const pocketPlacements = ['left chest', 'right chest', 'both chests', 'left hip', 'right hip', 'center front kangaroo', 'back right', 'back left'];

  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);
  const [printPrompt, setPrintPrompt] = useState('');
  const [printFile, setPrintFile] = useState<File | null>(null);
  const [printPlacement, setPrintPlacement] = useState('all-over');
  const [printScale, setPrintScale] = useState('');
  const [printRepeat, setPrintRepeat] = useState('tile');
  const printPlacements = ['all-over', 'yoke', 'cuff', 'hem', 'pant hem', 'side panel', 'waistband', 'chest', 'back', 'collar', 'placket', 'placement'];
  const printRepeats = ['tile', 'half-drop', 'brick'];

  const [isSilhouetteModalOpen, setIsSilhouetteModalOpen] = useState(false);
  const [garmentLength, setGarmentLength] = useState('');
  const [sleeveLength, setSleeveLength] = useState('');
  const [necklineDepth, setNecklineDepth] = useState('');
  const [necklineShape, setNecklineShape] = useState('Round');
  const [sleeveType, setSleeveType] = useState('Short');
  const [fit, setFit] = useState('Regular');
  const necklineShapes = ['Round', 'V-Neck', 'Boat', 'Square', 'Mandarin Collar'];
  const sleeveTypes = ['Short', '3/4', 'Long', 'Cap', 'Sleeveless', 'Bell', 'Raglan'];
  const fits = ['Slim', 'Regular', 'Relaxed', 'Oversized'];

  const chatContainerRef = useRef<HTMLDivElement>(null);
  const uploadInputRef = useRef<HTMLInputElement>(null);
  const isInitializing = useRef(true);

  useEffect(() => {
    try {
        const session = startFashionChat();
        setChatSession(session);
        handleSendMessage(session, "Hello");
    } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to start chat session.');
        console.error(err);
    }
  }, []);

  useEffect(() => {
    if (chatContainerRef.current) {
      chatContainerRef.current.scrollTop = chatContainerRef.current.scrollHeight;
    }
  }, [messages]);

  const downloadJson = (content: string, fileName: string) => {
    const a = document.createElement("a");
    const file = new Blob([content], { type: "application/json" });
    a.href = URL.createObjectURL(file);
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(a.href);
  };

  const handleSendMessage = async (session: Chat | null = chatSession, messageText: string = inputValue) => {
    if (!session || !messageText.trim()) return;

    if (!isInitializing.current) {
        const userMessage: Message = { id: `msg-${Date.now()}`, sender: 'user', text: messageText.trim() };
        setMessages(prev => [...prev, userMessage]);
    }
    isInitializing.current = false;
    
    if (messageText.trim().toLowerCase().startsWith('new') || messageText.trim().toLowerCase().startsWith('start')) {
        setLatestImage(null);
    }

    setInputValue('');
    setIsLoading(true);
    setError('');
    setRetryAction(null);

    try {
      const parts: (string | Part)[] = [{ text: messageText.trim() }];
      if (latestImage) {
        parts.unshift({
          inlineData: { data: latestImage.data, mimeType: latestImage.mimeType }
        });
      }

      const response = await session.sendMessage({ message: parts });
      const aiResponseText = response.text || '';
      
      const jsonRegex = /```json\n([\s\S]*?)\n```/;
      const jsonMatch = aiResponseText.match(jsonRegex);
      if (jsonMatch && jsonMatch[1]) {
          try {
              const jsonString = jsonMatch[1];
              JSON.parse(jsonString); 
              downloadJson(jsonString, 'garment-spec.json');
          } catch (e) {
              console.error("AI returned invalid JSON for spec export:", e);
              setError("The AI generated an invalid spec sheet. You can see the attempt in the chat history.");
          }
      }

      const imagePromptRegex = /\[IMAGE_PROMPT: ([\s\S]*?)\]/g;
      const match = imagePromptRegex.exec(aiResponseText);
      
      const textPart = aiResponseText.replace(imagePromptRegex, '').trim();
      const textMessageId = `msg-${Date.now()}`;
      if (textPart) {
        setMessages(prev => [...prev, { id: textMessageId, sender: 'ai', text: textPart }]);
      }

      if (match) {
        const prompt = match[1];
        const placeholderId = `img-placeholder-${Date.now()}`;
        setMessages(prev => [...prev, { id: placeholderId, sender: 'ai', text: '', isLoadingImage: true }]);

        try {
          const newImageData = latestImage
            ? await editImageWithPrompt(latestImage.data, latestImage.mimeType, prompt)
            : await generateImageFromPrompt(prompt);

          if (newImageData) {
            const newMimeType = 'image/png';
            setLatestImage({ messageId: placeholderId, data: newImageData, mimeType: newMimeType });
            setMessages(prev => prev.map(m =>
              m.id === placeholderId
                ? { id: placeholderId, sender: 'ai', text: '', image: `data:${newMimeType};base64,${newImageData}` }
                : m
            ));
          } else {
            throw new Error('Image generation failed to return data.');
          }
        } catch (imageError) {
          console.error("Image generation/editing error:", imageError);
          setMessages(prev => prev.map(m =>
            m.id === placeholderId
              ? { id: placeholderId, sender: 'ai', text: 'Sorry, I was unable to create the visual for that.' }
              : m
          ));
        }
      }
    } catch (err) {
      const friendlyError = "Stitch had trouble with that request. Please try rephrasing or click retry.";
      setError(friendlyError);
      setRetryAction(() => () => handleSendMessage(chatSession, messageText));
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleKeyPress = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter' && !isLoading) {
      handleSendMessage();
    }
  };

  const handleEditImage = (messageId: string, imageSrc: string) => {
    setImageToEdit({messageId, src: imageSrc});
    setIsEditing(true);
  };

  const handleSaveEditedImage = (dataUrl: string) => {
    if (!imageToEdit) return;

    const base64Data = dataUrl.split(',')[1];
    const mimeType = 'image/png';
    
    setMessages(prev => prev.map(m => 
        m.id === imageToEdit.messageId 
        ? {...m, image: dataUrl} 
        : m
    ));

    setLatestImage({ messageId: imageToEdit.messageId, data: base64Data, mimeType });

    setIsEditing(false);
    setImageToEdit(null);
  };

  const handleFileSelect = (file: File | null) => {
    if (!file) return;

    setIsLoading(true);
    setError('');
    setRetryAction(null);

    const reader = new FileReader();
    
    reader.onloadend = () => {
        try {
            const base64Url = reader.result as string;
            if (!base64Url) throw new Error("File could not be read.");
            
            const base64Data = base64Url.split(',')[1];
            const mimeType = file.type;

            const messageId = `msg-${Date.now()}`;
            setLatestImage({ messageId, data: base64Data, mimeType });

            const userMessage: Message = {
                id: messageId,
                sender: 'user',
                text: 'Starting with this uploaded image.',
                image: base64Url,
            };
            setMessages(prev => [...prev, userMessage]);
        } catch (err) {
            const errorMessage = err instanceof Error ? err.message : 'Failed to process image.';
            setError(errorMessage);
            console.error(err);
        } finally {
            setIsLoading(false);
        }
    };

    reader.onerror = () => {
        setError('Failed to read the selected file.');
        setIsLoading(false);
    };

    reader.readAsDataURL(file);
  };

  const handleFileSelectedFromInput = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] || null;
    handleFileSelect(file);
    if (uploadInputRef.current) {
        uploadInputRef.current.value = "";
    }
  };
  
  const handleSetActiveImage = (messageId: string, imageSrc: string) => {
    const [header, base64Data] = imageSrc.split(',');
    if (!header || !base64Data) {
        setError('Could not process this image.');
        return;
    }
    const mimeTypeMatch = header.match(/:(.*?);/);
    if (!mimeTypeMatch || !mimeTypeMatch[1]) {
        setError('Could not determine image type.');
        return;
    }
    const mimeType = mimeTypeMatch[1];
    setLatestImage({ messageId, data: base64Data, mimeType });
  };

  const handleAddEmbroidery = async () => {
    const finalPlacement = embroideryPlacement === 'Custom...' ? customEmbroideryPlacement : embroideryPlacement;
    
    if ((!embroideryPrompt.trim() && !embroideryFile) || !latestImage || !finalPlacement.trim()) {
        setError('Please provide an embroidery description or file, a base garment, and specify the placement.');
        return;
    }
    
    if (finalPlacement === 'Manual Placement...') {
        setManualEmbroideryArgs({ prompt: embroideryPrompt, file: embroideryFile, size: embroiderySize });
        setIsManualPlacement(true);
        setImageToEdit({ messageId: latestImage.messageId, src: `data:${latestImage.mimeType};base64,${latestImage.data}`});
        setIsEditing(true);
        setIsEmbroideryModalOpen(false);
        return;
    }

    const userMessage: Message = { 
      id: `msg-${Date.now()}`, 
      sender: 'user', 
      text: `Add embroidery to the ${finalPlacement}.${embroideryFile ? ' Using the uploaded design.' : ''}` 
    };
    setMessages(prev => [...prev, userMessage]);
    
    setIsLoading(true);
    setError('');
    setRetryAction(null);
    setIsEmbroideryModalOpen(false);
    const placeholderId = `img-placeholder-${Date.now()}`;
    setMessages(prev => [...prev, { id: placeholderId, sender: 'ai', text: '', isLoadingImage: true }]);

    try {
        const baseImagePart: Part = {
            inlineData: { data: latestImage.data, mimeType: latestImage.mimeType }
        };
        const allParts: Part[] = [baseImagePart];

        let promptText = '';
        if (embroideryFile) {
            const embroideryImagePart = await fileToGenerativePart(embroideryFile);
            allParts.push(embroideryImagePart);
            promptText = `Apply the provided embroidery image as a motif.`;
            if (embroideryPrompt.trim()) {
                promptText += ` Use this description for stylistic guidance: "${embroideryPrompt.trim()}".`;
            }
        } else {
            promptText = `Add embroidery with a "${embroideryPrompt.trim()}" motif.`;
        }
        
        if (embroideryOutline.trim()) {
            promptText += ` IMPORTANT: Generate this embroidery as an OUTLINE ONLY, using a '${embroideryOutline.trim()}' stitch style. Do not fill in the design.`;
        }

        if (finalPlacement === 'Border') {
            promptText += ` Create this as a vertical border pattern running down the garment, like along a placket or centerline.`;
        } else {
            promptText += ` Place it on the ${finalPlacement} of the garment.`;
        }
        
        if (embroiderySize.trim()) {
            promptText += ` The embroidery size should be approximately ${embroiderySize.trim()}.`;
        }
        
        promptText += ` Keep the original garment design and color intact, only adding the new embroidery.`;
        
        allParts.push({ text: promptText });
        
        const newImageData = await editImageWithMultipleInputs(allParts);

        if (newImageData) {
            const newMimeType = 'image/png';
            setLatestImage({ messageId: placeholderId, data: newImageData, mimeType: newMimeType });

            setMessages(prev => prev.map(m =>
              m.id === placeholderId
                ? { 
                    id: placeholderId, 
                    sender: 'ai', 
                    text: `Here is the garment with the embroidery added to the ${finalPlacement}.`, 
                    image: `data:${newMimeType};base64,${newImageData}` 
                  }
                : m
            ));
        } else {
            throw new Error('Image editing failed to return data.');
        }

    } catch (err) {
      const friendlyError = 'The AI failed to add the embroidery. This can be due to complex inputs. Please try again.';
      setError(friendlyError);
      setRetryAction(() => handleAddEmbroidery);
      setMessages(prev => prev.filter(m => m.id !== placeholderId));
      console.error(err);
    } finally {
        setIsLoading(false);
        setEmbroideryFile(null);
        setEmbroideryPrompt('');
        setEmbroideryPlacement('yoke');
        setCustomEmbroideryPlacement('');
        setEmbroiderySize('');
        setEmbroideryOutline('');
    }
  };

  const handleConfirmManualPlacement = async (maskDataUrl: string) => {
    if (!latestImage || !manualEmbroideryArgs) {
        setError('Something went wrong, missing image or embroidery data for manual placement.');
        return;
    }
    
    setIsEditing(false);
    setImageToEdit(null);
    setIsManualPlacement(false);

    const userMessage: Message = { 
      id: `msg-${Date.now()}`, 
      sender: 'user', 
      text: `Add embroidery to the manually selected area.` 
    };
    setMessages(prev => [...prev, userMessage]);
    
    setIsLoading(true);
    setError('');
    setRetryAction(null);
    const placeholderId = `img-placeholder-${Date.now()}`;
    setMessages(prev => [...prev, { id: placeholderId, sender: 'ai', text: '', isLoadingImage: true }]);

    try {
        const baseImagePart = base64ToGenerativePart(latestImage.data, latestImage.mimeType);
        const maskImagePart = base64ToGenerativePart(maskDataUrl.split(',')[1], 'image/png');
        const embroideryFilePart = manualEmbroideryArgs.file ? await fileToGenerativePart(manualEmbroideryArgs.file) : null;
        
        const newImageData = await generateEmbroideryWithMask(baseImagePart, maskImagePart, embroideryFilePart, manualEmbroideryArgs.prompt, manualEmbroideryArgs.size);

        if (newImageData) {
            const newMimeType = 'image/png';
            setLatestImage({ messageId: placeholderId, data: newImageData, mimeType: newMimeType });
            setMessages(prev => prev.map(m =>
              m.id === placeholderId
                ? { 
                    id: placeholderId, 
                    sender: 'ai', 
                    text: `Here is the design with the manually placed embroidery.`, 
                    image: `data:${newMimeType};base64,${newImageData}` 
                  }
                : m
            ));
        } else {
            throw new Error('Image editing with mask failed to return data.');
        }

    } catch (err) {
      const friendlyError = 'The AI failed to apply embroidery to the selected area. Please try again.';
      setError(friendlyError);
      setRetryAction(() => () => handleConfirmManualPlacement(maskDataUrl));
      setMessages(prev => prev.filter(m => m.id !== placeholderId));
      console.error(err);
    } finally {
        setIsLoading(false);
        setManualEmbroideryArgs(null);
        setEmbroideryFile(null);
        setEmbroideryPrompt('');
        setEmbroideryPlacement('yoke');
        setCustomEmbroideryPlacement('');
        setEmbroiderySize('');
    }
  };

  const handleAddPocket = async () => {
    if (!pocketStyle.trim() || !latestImage) {
        setError('Please describe the pocket style, and ensure a base garment is visible.');
        return;
    }

    const userMessage: Message = { 
      id: `msg-${Date.now()}`, 
      sender: 'user', 
      text: `Add a ${pocketStyle} to the ${pocketPlacement}.` 
    };
    setMessages(prev => [...prev, userMessage]);

    setIsLoading(true);
    setError('');
    setRetryAction(null);
    setIsPocketModalOpen(false);
    const placeholderId = `img-placeholder-${Date.now()}`;
    setMessages(prev => [...prev, { id: placeholderId, sender: 'ai', text: '', isLoadingImage: true }]);
    
    try {
        const prompt = `Add a ${pocketStyle} to the ${pocketPlacement} of the garment. ${pocketDetails ? pocketDetails : ''} Make sure it integrates realistically with the fabric and lighting.`;
        
        const newImageData = await editImageWithPrompt(latestImage.data, latestImage.mimeType, prompt);

        if (newImageData) {
            const newMimeType = 'image/png';
            setLatestImage({ messageId: placeholderId, data: newImageData, mimeType: newMimeType });
            setMessages(prev => prev.map(m =>
              m.id === placeholderId
                ? { 
                    id: placeholderId, 
                    sender: 'ai', 
                    text: `Here is the design with the pocket added to the ${pocketPlacement}.`, 
                    image: `data:${newMimeType};base64,${newImageData}` 
                  }
                : m
            ));
        } else {
            throw new Error('Image editing failed to return data.');
        }

    } catch (err) {
        const friendlyError = "The AI failed to add the pocket. The placement might not be suitable for the garment. Please try again.";
        setError(friendlyError);
        setRetryAction(() => handleAddPocket);
        setMessages(prev => prev.filter(m => m.id !== placeholderId));
        console.error(err);
    } finally {
        setIsLoading(false);
        setPocketStyle('');
        setPocketPlacement('left chest');
        setPocketDetails('');
    }
  };

  const handleAddPrint = async () => {
    if ((!printPrompt.trim() && !printFile) || !latestImage) {
        setError('Please provide a print description or file, and ensure a base garment is visible.');
        return;
    }

    const userMessage: Message = { 
      id: `msg-${Date.now()}`, 
      sender: 'user', 
      text: `Add a print to the ${printPlacement}.${printFile ? ' Using the uploaded design.' : ''}` 
    };
    setMessages(prev => [...prev, userMessage]);

    setIsLoading(true);
    setError('');
    setRetryAction(null);
    setIsPrintModalOpen(false);
    const placeholderId = `img-placeholder-${Date.now()}`;
    setMessages(prev => [...prev, { id: placeholderId, sender: 'ai', text: '', isLoadingImage: true }]);
    
    try {
        const baseImagePart: Part = {
            inlineData: { data: latestImage.data, mimeType: latestImage.mimeType }
        };
        const allParts: Part[] = [baseImagePart];

        let promptText = '';
        if (printFile) {
            const printImagePart = await fileToGenerativePart(printFile);
            allParts.push(printImagePart);
            promptText = `Apply the provided image as a print motif.`;
            if (printPrompt.trim()) {
                promptText += ` Use this description for stylistic guidance: "${printPrompt.trim()}".`;
            }
        } else {
            promptText = `Add a print with a "${printPrompt.trim()}" motif.`;
        }

        if (printPlacement === 'all-over') {
            promptText += ` Apply this as an all-over print, repeating in a '${printRepeat}' style.`;
        } else {
            promptText += ` Place this print as a single placement on the ${printPlacement} of the garment.`;
        }

        if (printScale.trim()) {
            promptText += ` The print scale should be approximately ${printScale.trim()}.`;
        }

        promptText += ` The print should look realistic on the fabric, following its drape and texture. Preserve the rest of the garment, only adding the print.`;

        allParts.push({ text: promptText });
        
        const newImageData = await editImageWithMultipleInputs(allParts);

        if (newImageData) {
            const newMimeType = 'image/png';
            setLatestImage({ messageId: placeholderId, data: newImageData, mimeType: newMimeType });
            setMessages(prev => prev.map(m =>
              m.id === placeholderId
                ? { 
                    id: placeholderId, 
                    sender: 'ai', 
                    text: `Here is the garment with the print applied to the ${printPlacement}.`, 
                    image: `data:${newMimeType};base64,${newImageData}` 
                  }
                : m
            ));
        } else {
            throw new Error('Image editing failed to return data.');
        }

    } catch (err) {
      const friendlyError = "The AI failed to apply the print. Please check your inputs and try again.";
      setError(friendlyError);
      setRetryAction(() => handleAddPrint);
      setMessages(prev => prev.filter(m => m.id !== placeholderId));
      console.error(err);
    } finally {
        setIsLoading(false);
        setPrintFile(null);
        setPrintPrompt('');
        setPrintPlacement('all-over');
        setPrintScale('');
        setPrintRepeat('tile');
    }
  };

  const handleEditSilhouette = async () => {
    if (!latestImage) {
        setError('Please ensure a base garment is active.');
        return;
    }

    let promptParts: string[] = [];
    if (garmentLength) promptParts.push(`overall length to ${garmentLength}cm`);
    if (sleeveLength) promptParts.push(`sleeve length to ${sleeveLength}cm`);
    if (necklineDepth) promptParts.push(`neckline depth of approximately ${necklineDepth}cm`);
    if (necklineShape) promptParts.push(`neckline shape to a ${necklineShape}`);
    if (sleeveType) promptParts.push(`sleeve type to ${sleeveType}`);
    if (fit) promptParts.push(`overall fit to ${fit}`);

    if (promptParts.length === 0) {
        setError('Please specify at least one change.');
        return;
    }

    const prompt = `Edit the garment's silhouette. Adjust the ${promptParts.join(', ')}. Realistically modify the drape and proportions based on these changes while preserving the existing fabric, colors, and any prints or embroidery.`;

    const userMessage: Message = { 
      id: `msg-${Date.now()}`, 
      sender: 'user', 
      text: `Applying silhouette changes: ${promptParts.join(', ')}.` 
    };
    setMessages(prev => [...prev, userMessage]);

    setIsLoading(true);
    setError('');
    setRetryAction(null);
    setIsSilhouetteModalOpen(false);
    const placeholderId = `img-placeholder-${Date.now()}`;
    setMessages(prev => [...prev, { id: placeholderId, sender: 'ai', text: '', isLoadingImage: true }]);
    
    try {
        const newImageData = await editImageWithPrompt(latestImage.data, latestImage.mimeType, prompt);

        if (newImageData) {
            const newMimeType = 'image/png';
            setLatestImage({ messageId: placeholderId, data: newImageData, mimeType: newMimeType });
            setMessages(prev => prev.map(m =>
              m.id === placeholderId
                ? { 
                    id: placeholderId, 
                    sender: 'ai', 
                    text: `Here is the design with the updated silhouette.`, 
                    image: `data:${newMimeType};base64,${newImageData}` 
                  }
                : m
            ));
        } else {
            throw new Error('Image editing failed to return data.');
        }

    } catch (err) {
        const friendlyError = "The AI couldn't modify the silhouette as requested. The changes might be too drastic for the base image. Please try again with smaller adjustments.";
        setError(friendlyError);
        setRetryAction(() => handleEditSilhouette);
        setMessages(prev => prev.filter(m => m.id !== placeholderId));
        console.error(err);
    } finally {
        setIsLoading(false);
        setGarmentLength('');
        setSleeveLength('');
        setNecklineDepth('');
        setNecklineShape('Round');
        setSleeveType('Short');
        setFit('Regular');
    }
  };

  const handleExportSpecJson = () => {
    if (!latestImage) {
        setError("Please generate or select a garment to export its spec.");
        return;
    }
    handleSendMessage(chatSession, "generate techpack json");
  };

  const handleExportPdf = () => {
    if (!latestImage) {
        setError("Please generate or select a garment to export its tech pack.");
        return;
    }
    const prompt = "Generate a single, professional tech pack summary page based on the current garment design. The output must be a single, clean image formatted for printing. Include the following elements arranged neatly: 1. A clean, 2D 'front view' flat illustration. 2. A clean, 2D 'back view' flat illustration. 3. A text block summarizing the key specifications (garment type, fabric, fit, key details). Do not include any 3D models or photos, only line art flats and text.";
    handleSendMessage(chatSession, prompt);
  };

  const handleSaveDesign = () => {
    if (messages.length <= 1 && !latestImage) {
        setError("Nothing to save yet.");
        return;
    }
    try {
        const designState = {
            messages,
            latestImage,
        };
        localStorage.setItem(SAVE_KEY, JSON.stringify(designState));
        alert('Design saved successfully!');
    } catch (e) {
        console.error("Failed to save design:", e);
        setError("Could not save the design. The browser's local storage might be full.");
    }
  };

  const handleLoadDesign = () => {
    try {
        const savedStateJSON = localStorage.getItem(SAVE_KEY);
        if (savedStateJSON) {
            const savedState = JSON.parse(savedStateJSON);
            if (savedState.messages && savedState.latestImage !== undefined) {
                setMessages(savedState.messages);
                setLatestImage(savedState.latestImage);
                alert('Design loaded successfully!');
            } else {
                alert('Saved design data is corrupted or in an old format.');
            }
        } else {
            alert('No saved design found.');
        }
    } catch (e) {
        console.error("Failed to load design:", e);
        setError("Could not load the design. The saved data might be corrupted.");
    }
  };


  const renderMessageContent = (text: string) => {
      const parts: React.ReactNode[] = [];
      let lastIndex = 0;
      const regex = /(```json\n([\s\S]*?)\n```)/g;
      let match;
      let key = 0;

      while ((match = regex.exec(text)) !== null) {
          if (match.index > lastIndex) {
              parts.push(text.substring(lastIndex, match.index));
          }
          if (match[1]) {
              parts.push(
                  <pre key={`json-${key++}`} className="bg-gray-900 p-4 rounded-md overflow-x-auto text-sm my-2 border border-gray-600">
                      <code className="text-indigo-300">{match[2]}</code>
                  </pre>
              );
          }
          lastIndex = match.index + match[0].length;
      }

      if (lastIndex < text.length) {
          parts.push(text.substring(lastIndex));
      }

      return parts.length > 0 ? <>{parts}</> : <>{text}</>;
  };
  
  const onSaveCanvas = isManualPlacement ? handleConfirmManualPlacement : handleSaveEditedImage;
  const canvasMode = isManualPlacement ? 'mask' : 'sketch';
  const canvasTitle = isManualPlacement ? 'Define Embroidery Area' : 'Edit Sketch';

  return (
    <div className="max-w-7xl mx-auto">
        <button onClick={() => onNavigate(Page.Home)} className="flex items-center gap-2 text-sm text-indigo-400 hover:text-indigo-300 transition-colors mb-6">
            <ArrowLeft size={18} />
            Back to All Tools
        </button>
        <div className="mb-8 text-center">
            <h2 className="text-3xl font-bold text-white">Create Your Fashion</h2>
            <p className="mt-2 text-gray-400 max-w-2xl mx-auto">An interactive AI design workspace. Chat with the AI to sketch garments, generate embroidery, recolor fabrics, and more.</p>
        </div>
    
        {isEditing && imageToEdit && (
            <div className="fixed inset-0 bg-gray-900/80 backdrop-blur-sm z-50 flex items-center justify-center">
                <div className="bg-gray-800 rounded-xl shadow-2xl border border-gray-700 w-[95vw] h-[90vh] p-4 flex flex-col">
                   <div className="flex justify-between items-center mb-4">
                        <h3 className="text-xl font-bold text-white">{canvasTitle}</h3>
                        <Button onClick={() => { setIsEditing(false); setIsManualPlacement(false); }} variant="secondary" className="p-2 h-auto"><X /></Button>
                   </div>
                   <div className="flex-grow relative">
                     <DesignCanvas 
                        baseImageSrc={imageToEdit.src} 
                        onSave={onSaveCanvas}
                        canvasMode={canvasMode}
                        title={canvasTitle}
                     />
                   </div>
                </div>
            </div>
        )}

        {isEmbroideryModalOpen && (
          <div className="fixed inset-0 bg-gray-900/80 backdrop-blur-sm z-50 flex items-center justify-center">
            <div className="bg-gray-800 rounded-xl shadow-2xl border border-gray-700 w-full max-w-lg p-6">
              <div className="flex justify-between items-center mb-6">
                  <h3 className="text-xl font-bold text-white">Add Embroidery</h3>
                  <button onClick={() => setIsEmbroideryModalOpen(false)} className="p-1 rounded-full hover:bg-gray-700"><X size={20} /></button>
              </div>
              <div className="space-y-6">
                <div>
                  <label htmlFor="embroidery-file" className="block text-sm font-medium text-gray-300 mb-2">Upload Embroidery Design (Optional)</label>
                  <FileInput onFileChange={setEmbroideryFile} acceptedFileTypes="image/*" label="Upload outline or motif"/>
                </div>
                <div>
                  <label htmlFor="embroidery-prompt" className="block text-sm font-medium text-gray-300 mb-1">Describe Embroidery Motif or Style</label>
                  <input 
                    type="text" 
                    id="embroidery-prompt"
                    value={embroideryPrompt}
                    onChange={(e) => setEmbroideryPrompt(e.target.value)}
                    placeholder="e.g., floral motif, geometric pattern"
                    className="w-full bg-gray-700 p-2 rounded-md border border-gray-600 focus:ring-indigo-500 focus:border-indigo-500 text-white"
                  />
                </div>
                <div>
                  <label htmlFor="embroidery-outline" className="block text-sm font-medium text-gray-300 mb-1">Outline Style (Optional)</label>
                  <p className="text-xs text-gray-400 mb-1">If filled, generates an outline instead of a filled design.</p>
                  <input
                    type="text"
                    id="embroidery-outline"
                    value={embroideryOutline}
                    onChange={(e) => setEmbroideryOutline(e.target.value)}
                    placeholder="e.g., thin satin stitch, chain stitch"
                    className="w-full bg-gray-700 p-2 rounded-md border border-gray-600 focus:ring-indigo-500 focus:border-indigo-500 text-white"
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="embroidery-placement" className="block text-sm font-medium text-gray-300 mb-1">Placement</label>
                      <select
                        id="embroidery-placement"
                        value={embroideryPlacement}
                        onChange={(e) => setEmbroideryPlacement(e.target.value)}
                        className="w-full bg-gray-700 border border-gray-600 rounded-md py-2 px-3 text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      >
                        {embroideryPlacements.map(p => <option key={p} value={p}>{p.charAt(0).toUpperCase() + p.slice(1)}</option>)}
                      </select>
                    </div>
                    <div>
                        <label htmlFor="embroidery-size" className="block text-sm font-medium text-gray-300 mb-1">Size (Optional)</label>
                        <input 
                            type="text" 
                            id="embroidery-size"
                            value={embroiderySize}
                            onChange={(e) => setEmbroiderySize(e.target.value)}
                            placeholder="e.g., 5cm wide"
                            className="w-full bg-gray-700 p-2 rounded-md border border-gray-600 focus:ring-indigo-500 focus:border-indigo-500 text-white"
                        />
                    </div>
                </div>
                 {embroideryPlacement === 'Custom...' && (
                    <div className="mt-2">
                      <label htmlFor="custom-embroidery-placement" className="sr-only">Custom Placement Description</label>
                      <input 
                        type="text" 
                        id="custom-embroidery-placement"
                        value={customEmbroideryPlacement}
                        onChange={(e) => setCustomEmbroideryPlacement(e.target.value)}
                        placeholder="e.g., on the left shoulder"
                        className="w-full bg-gray-700 p-2 rounded-md border border-gray-600 focus:ring-indigo-500 focus:border-indigo-500 text-white"
                      />
                    </div>
                  )}
              </div>
              <div className="mt-8 flex justify-end">
                <Button onClick={handleAddEmbroidery} disabled={isLoading || (!embroideryPrompt.trim() && !embroideryFile) || (embroideryPlacement === 'Custom...' && !customEmbroideryPlacement.trim())}>
                  Generate Embroidery
                </Button>
              </div>
            </div>
          </div>
        )}

        {isPocketModalOpen && (
          <div className="fixed inset-0 bg-gray-900/80 backdrop-blur-sm z-50 flex items-center justify-center">
            <div className="bg-gray-800 rounded-xl shadow-2xl border border-gray-700 w-full max-w-lg p-6">
              <div className="flex justify-between items-center mb-6">
                  <h3 className="text-xl font-bold text-white">Add Pocket</h3>
                  <button onClick={() => setIsPocketModalOpen(false)} className="p-1 rounded-full hover:bg-gray-700"><X size={20} /></button>
              </div>
              <div className="space-y-6">
                <div>
                  <label htmlFor="pocket-style" className="block text-sm font-medium text-gray-300 mb-1">Describe Pocket Style</label>
                  <input 
                    type="text" 
                    id="pocket-style"
                    value={pocketStyle}
                    onChange={(e) => setPocketStyle(e.target.value)}
                    placeholder="e.g., patch, welt, kangaroo, seam pocket"
                    className="w-full bg-gray-700 p-2 rounded-md border border-gray-600 focus:ring-indigo-500 focus:border-indigo-500 text-white"
                  />
                </div>
                <div>
                  <label htmlFor="pocket-placement" className="block text-sm font-medium text-gray-300 mb-1">Placement</label>
                  <select
                    id="pocket-placement"
                    value={pocketPlacement}
                    onChange={(e) => setPocketPlacement(e.target.value)}
                    className="w-full bg-gray-700 border border-gray-600 rounded-md py-2 px-3 text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    {pocketPlacements.map(p => <option key={p} value={p}>{p.charAt(0).toUpperCase() + p.slice(1)}</option>)}
                  </select>
                </div>
                <div>
                  <label htmlFor="pocket-details" className="block text-sm font-medium text-gray-300 mb-1">Additional Details (Optional)</label>
                  <input 
                    type="text" 
                    id="pocket-details"
                    value={pocketDetails}
                    onChange={(e) => setPocketDetails(e.target.value)}
                    placeholder="e.g., add a button flap, use contrast stitching"
                    className="w-full bg-gray-700 p-2 rounded-md border border-gray-600 focus:ring-indigo-500 focus:border-indigo-500 text-white"
                  />
                </div>
              </div>
              <div className="mt-8 flex justify-end">
                <Button onClick={handleAddPocket} disabled={!pocketStyle.trim() || isLoading}>
                  Generate Pocket
                </Button>
              </div>
            </div>
          </div>
        )}
        
        {isPrintModalOpen && (
          <div className="fixed inset-0 bg-gray-900/80 backdrop-blur-sm z-50 flex items-center justify-center">
            <div className="bg-gray-800 rounded-xl shadow-2xl border border-gray-700 w-full max-w-lg p-6">
              <div className="flex justify-between items-center mb-6">
                  <h3 className="text-xl font-bold text-white">Add Print</h3>
                  <button onClick={() => setIsPrintModalOpen(false)} className="p-1 rounded-full hover:bg-gray-700"><X size={20} /></button>
              </div>
              <div className="space-y-6">
                <div>
                  <label htmlFor="print-file" className="block text-sm font-medium text-gray-300 mb-2">Upload Print Motif (Optional)</label>
                  <FileInput onFileChange={setPrintFile} acceptedFileTypes="image/*" label="Upload motif image"/>
                </div>
                <div>
                  <label htmlFor="print-prompt" className="block text-sm font-medium text-gray-300 mb-1">Describe Print</label>
                  <input 
                    type="text" 
                    id="print-prompt"
                    value={printPrompt}
                    onChange={(e) => setPrintPrompt(e.target.value)}
                    placeholder="e.g., small polka dots, vintage floral"
                    className="w-full bg-gray-700 p-2 rounded-md border border-gray-600 focus:ring-indigo-500 focus:border-indigo-500 text-white"
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="print-placement" className="block text-sm font-medium text-gray-300 mb-1">Placement</label>
                      <select
                        id="print-placement"
                        value={printPlacement}
                        onChange={(e) => setPrintPlacement(e.target.value)}
                        className="w-full bg-gray-700 border border-gray-600 rounded-md py-2 px-3 text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      >
                        {printPlacements.map(p => <option key={p} value={p}>{p.charAt(0).toUpperCase() + p.slice(1)}</option>)}
                      </select>
                    </div>
                     <div>
                        <label htmlFor="print-repeat" className="block text-sm font-medium text-gray-300 mb-1">Repeat Style</label>
                        <select
                          id="print-repeat"
                          value={printRepeat}
                          onChange={(e) => setPrintRepeat(e.target.value)}
                          className="w-full bg-gray-700 border border-gray-600 rounded-md py-2 px-3 text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                          disabled={printPlacement !== 'all-over'}
                        >
                          {printRepeats.map(p => <option key={p} value={p}>{p.charAt(0).toUpperCase() + p.slice(1)}</option>)}
                        </select>
                    </div>
                </div>
                 <div>
                    <label htmlFor="print-scale" className="block text-sm font-medium text-gray-300 mb-1">Scale (Optional)</label>
                    <input 
                        type="text" 
                        id="print-scale"
                        value={printScale}
                        onChange={(e) => setPrintScale(e.target.value)}
                        placeholder="e.g., 2cm wide, large scale"
                        className="w-full bg-gray-700 p-2 rounded-md border border-gray-600 focus:ring-indigo-500 focus:border-indigo-500 text-white"
                    />
                </div>
              </div>
              <div className="mt-8 flex justify-end">
                <Button onClick={handleAddPrint} disabled={isLoading || (!printPrompt.trim() && !printFile)}>
                  Generate Print
                </Button>
              </div>
            </div>
          </div>
        )}

        {isSilhouetteModalOpen && (
            <div className="fixed inset-0 bg-gray-900/80 backdrop-blur-sm z-50 flex items-center justify-center">
                <div className="bg-gray-800 rounded-xl shadow-2xl border border-gray-700 w-full max-w-lg p-6">
                    <div className="flex justify-between items-center mb-6">
                        <h3 className="text-xl font-bold text-white">Edit Silhouette</h3>
                        <button onClick={() => setIsSilhouetteModalOpen(false)} className="p-1 rounded-full hover:bg-gray-700"><X size={20} /></button>
                    </div>
                    <div className="space-y-4">
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                            <div>
                                <label htmlFor="garment-length" className="block text-sm font-medium text-gray-300 mb-1">Length (cm)</label>
                                <input type="number" id="garment-length" value={garmentLength} onChange={(e) => setGarmentLength(e.target.value)} placeholder="e.g., 90" className="w-full bg-gray-700 p-2 rounded-md border border-gray-600 focus:ring-indigo-500 focus:border-indigo-500 text-white" />
                            </div>
                            <div>
                                <label htmlFor="sleeve-length" className="block text-sm font-medium text-gray-300 mb-1">Sleeve Length (cm)</label>
                                <input type="number" id="sleeve-length" value={sleeveLength} onChange={(e) => setSleeveLength(e.target.value)} placeholder="e.g., 45" className="w-full bg-gray-700 p-2 rounded-md border border-gray-600 focus:ring-indigo-500 focus:border-indigo-500 text-white" />
                            </div>
                            <div>
                                <label htmlFor="neckline-depth" className="block text-sm font-medium text-gray-300 mb-1">Neckline Depth (cm)</label>
                                <input type="number" id="neckline-depth" value={necklineDepth} onChange={(e) => setNecklineDepth(e.target.value)} placeholder="e.g., 15" className="w-full bg-gray-700 p-2 rounded-md border border-gray-600 focus:ring-indigo-500 focus:border-indigo-500 text-white" />
                            </div>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                            <div>
                                <label htmlFor="neckline-shape" className="block text-sm font-medium text-gray-300 mb-1">Neckline Shape</label>
                                <select id="neckline-shape" value={necklineShape} onChange={(e) => setNecklineShape(e.target.value)} className="w-full bg-gray-700 border border-gray-600 rounded-md py-2 px-3 text-white focus:outline-none focus:ring-2 focus:ring-indigo-500">
                                    {necklineShapes.map(s => <option key={s} value={s}>{s}</option>)}
                                </select>
                            </div>
                            <div>
                                <label htmlFor="sleeve-type" className="block text-sm font-medium text-gray-300 mb-1">Sleeve Type</label>
                                <select id="sleeve-type" value={sleeveType} onChange={(e) => setSleeveType(e.target.value)} className="w-full bg-gray-700 border border-gray-600 rounded-md py-2 px-3 text-white focus:outline-none focus:ring-2 focus:ring-indigo-500">
                                    {sleeveTypes.map(s => <option key={s} value={s}>{s}</option>)}
                                </select>
                            </div>
                            <div>
                                <label htmlFor="fit-style" className="block text-sm font-medium text-gray-300 mb-1">Fit</label>
                                <select id="fit-style" value={fit} onChange={(e) => setFit(e.target.value)} className="w-full bg-gray-700 border border-gray-600 rounded-md py-2 px-3 text-white focus:outline-none focus:ring-2 focus:ring-indigo-500">
                                    {fits.map(f => <option key={f} value={f}>{f}</option>)}
                                </select>
                            </div>
                        </div>
                    </div>
                    <div className="mt-8 flex justify-end">
                        <Button onClick={handleEditSilhouette} disabled={isLoading}>Apply Changes</Button>
                    </div>
                </div>
            </div>
        )}

      <div className="flex flex-col h-[70vh] bg-gray-800/50 rounded-lg border border-gray-700 shadow-xl">
        <div ref={chatContainerRef} className="flex-1 p-6 space-y-6 overflow-y-auto">
          {messages.map((msg) => (
            <div key={msg.id} className={`flex items-start gap-4 ${msg.sender === 'user' ? 'justify-end' : ''}`}>
              {msg.sender === 'ai' && (
                <div className="flex-shrink-0 w-10 h-10 rounded-full bg-indigo-600 flex items-center justify-center">
                  <Bot size={24} className="text-white" />
                </div>
              )}
              <div className={`max-w-xl p-4 rounded-xl ${msg.sender === 'user' ? 'bg-indigo-600 text-white' : 'bg-gray-700 text-gray-200'}`}>
                {msg.text && <div className="whitespace-pre-wrap">{renderMessageContent(msg.text)}</div>}
                {msg.isLoadingImage && (
                    <div className="flex items-center justify-center p-2">
                        <Spinner size={20} />
                        <span className="ml-3 text-gray-300">Stitch is sketching...</span>
                    </div>
                )}
                {msg.image && (
                    <div className={`relative mt-2 group ${latestImage?.messageId === msg.id ? 'ring-4 ring-offset-2 ring-offset-gray-700 ring-indigo-500 rounded-lg' : ''}`}>
                      <img src={msg.image} alt="AI generated design" className="rounded-lg max-w-full h-auto" />
                      <div className="absolute inset-0 bg-black/60 flex items-center justify-center gap-4 opacity-0 group-hover:opacity-100 transition-opacity duration-300 rounded-lg p-2">
                          <DownloadButton imageUrl={msg.image} fileNamePrefix={`design-${msg.id.substring(4)}`} compact={true} />
                          <Button onClick={() => handleEditImage(msg.id, msg.image!)} className="px-4 py-2 text-sm">Edit Sketch</Button>
                          {latestImage?.messageId !== msg.id && (
                            <Button variant="secondary" onClick={() => handleSetActiveImage(msg.id, msg.image!)} className="px-4 py-2 text-sm">Use as Base</Button>
                          )}
                      </div>
                       {latestImage?.messageId === msg.id && (
                          <div className="absolute top-2 right-2 bg-indigo-600 text-white rounded-full p-1.5 flex items-center justify-center pointer-events-none">
                            <CheckCircle size={16} />
                          </div>
                       )}
                    </div>
                )}
              </div>
              {msg.sender === 'user' && (
                <div className="flex-shrink-0 w-10 h-10 rounded-full bg-gray-600 flex items-center justify-center">
                  <User size={24} className="text-white" />
                </div>
              )}
            </div>
          ))}
           {isLoading && !messages.some(m => m.isLoadingImage) && (
                <div className="flex items-start gap-4">
                     <div className="flex-shrink-0 w-10 h-10 rounded-full bg-indigo-600 flex items-center justify-center">
                        <Bot size={24} className="text-white" />
                    </div>
                    <div className="max-w-xl p-4 rounded-xl bg-gray-700 text-gray-200 flex items-center">
                       <Spinner size={20} /> <span className="ml-2">Stitch is thinking...</span>
                    </div>
                </div>
            )}
        </div>
        <div className="p-4 border-t border-gray-700">
            <div className="px-2">
                <ErrorDisplay message={error} onRetry={retryAction || undefined} />
            </div>
          <div className="flex items-center gap-2 mt-2">
             <button
              onClick={() => setIsEmbroideryModalOpen(true)}
              className="p-3 bg-gray-700 border border-gray-600 rounded-md text-white hover:bg-gray-600 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              title={latestImage ? "Add Embroidery" : "Generate a garment first"}
              disabled={isLoading || !chatSession || !latestImage}
            >
              <Wand2 size={20} />
            </button>
            <button
              onClick={() => setIsPocketModalOpen(true)}
              className="p-3 bg-gray-700 border border-gray-600 rounded-md text-white hover:bg-gray-600 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              title={latestImage ? "Add Pocket" : "Generate a garment first"}
              disabled={isLoading || !chatSession || !latestImage}
            >
              <Pocket size={20} />
            </button>
             <button
              onClick={() => setIsPrintModalOpen(true)}
              className="p-3 bg-gray-700 border border-gray-600 rounded-md text-white hover:bg-gray-600 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              title={latestImage ? "Add Print" : "Generate a garment first"}
              disabled={isLoading || !chatSession || !latestImage}
            >
              <Layers size={20} />
            </button>
            <button
              onClick={() => setIsSilhouetteModalOpen(true)}
              className="p-3 bg-gray-700 border border-gray-600 rounded-md text-white hover:bg-gray-600 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              title={latestImage ? "Edit Silhouette" : "Generate a garment first"}
              disabled={isLoading || !chatSession || !latestImage}
            >
              <Edit3 size={20} />
            </button>
            <button
              onClick={handleExportSpecJson}
              className="p-3 bg-gray-700 border border-gray-600 rounded-md text-white hover:bg-gray-600 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              title={latestImage ? "Export Garment Spec JSON" : "Generate a garment first"}
              disabled={isLoading || !chatSession || !latestImage}
            >
              <ClipboardList size={20} />
            </button>
            <button
              onClick={handleExportPdf}
              className="p-3 bg-gray-700 border border-gray-600 rounded-md text-white hover:bg-gray-600 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              title={latestImage ? "Export Tech Pack PDF" : "Generate a garment first"}
              disabled={isLoading || !chatSession || !latestImage}
            >
              <FileText size={20} />
            </button>
            <button
              onClick={handleSaveDesign}
              className="p-3 bg-gray-700 border border-gray-600 rounded-md text-white hover:bg-gray-600 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              title="Save Design"
              disabled={isLoading || !chatSession || messages.length <= 1}
            >
              <Save size={20} />
            </button>
            <button
              onClick={handleLoadDesign}
              className="p-3 bg-gray-700 border border-gray-600 rounded-md text-white hover:bg-gray-600 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              title="Load Design"
              disabled={isLoading || !chatSession}
            >
              <FolderOpen size={20} />
            </button>
            <input 
                type="file" 
                ref={uploadInputRef} 
                onChange={handleFileSelectedFromInput} 
                className="hidden" 
                accept="image/*" 
            />
            <button
                onClick={() => uploadInputRef.current?.click()}
                className="p-3 bg-gray-700 border border-gray-600 rounded-md text-white hover:bg-gray-600 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                title={!latestImage ? "Upload Base Image" : "An image is already active. Start a new design to upload another."}
                disabled={isLoading || !chatSession || !!latestImage}
            >
                <UploadCloud size={20} />
            </button>
            <input
              type="text"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              onKeyPress={handleKeyPress}
              placeholder="e.g., 'new kurti' or 'make the sleeves longer'"
              className="flex-1 bg-gray-700 border border-gray-600 rounded-md py-3 px-4 text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 placeholder-gray-500"
              disabled={isLoading || !chatSession}
            />
            <Button onClick={() => handleSendMessage()} isLoading={isLoading} disabled={!inputValue.trim() || !chatSession}>
              <Send size={20} />
              <span className="sr-only">Send</span>
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default FashionCreatorModule;
