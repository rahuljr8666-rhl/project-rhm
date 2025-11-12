
import { GoogleGenAI, Modality, Part, Type, Chat } from "@google/genai";
import { ColorPalette, PatternData } from "../types";

const API_KEY = process.env.API_KEY;

if (!API_KEY) {
  throw new Error("API_KEY environment variable not set");
}

const ai = new GoogleGenAI({ apiKey: API_KEY });
const imageModel = 'gemini-2.5-flash-image';
const textModel = 'gemini-2.5-flash';

const colorSuggestionSchema = {
    type: Type.OBJECT,
    properties: {
        palettes: {
            type: Type.ARRAY,
            description: 'A list of suggested color palettes.',
            items: {
                type: Type.OBJECT,
                properties: {
                    name: { type: Type.STRING, description: 'A descriptive name for the palette, e.g., "Royal Sunrise"' },
                    colors: {
                        type: Type.ARRAY,
                        items: {
                            type: Type.OBJECT,
                            properties: {
                                name: { type: Type.STRING, description: 'The name of the color.' },
                                hex: { type: Type.STRING, description: 'The hex code for the color, e.g., #FF5733.' }
                            },
                            required: ['name', 'hex']
                        }
                    }
                },
                required: ['name', 'colors']
            }
        }
    },
    required: ['palettes']
};


// Utility to convert a File object to a Gemini Part
export const fileToGenerativePart = async (file: File): Promise<Part> => {
  const base64EncodedDataPromise = new Promise<string>((resolve) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve((reader.result as string).split(',')[1]);
    reader.readAsDataURL(file);
  });

  return {
    inlineData: {
      data: await base64EncodedDataPromise,
      mimeType: file.type,
    },
  };
};

// Utility to convert a base64 string to a Gemini Part
export const base64ToGenerativePart = (base64Data: string, mimeType: string): Part => {
  return {
    inlineData: {
      data: base64Data,
      mimeType: mimeType,
    },
  };
};

// Module 1: Embroidery
export const generateEmbroideryVisualization = async (embroideryImage: Part, fabricColor: string, garmentType: string) => {
  const colorPrompt = `Based on this embroidery design and a base fabric color of ${fabricColor}, suggest 3-5 beautiful yarn color palettes. Provide a descriptive name for each palette.`;
  const photoshootPrompt = `Generate a single, photorealistic, professional studio photoshoot image. The image must feature a model wearing a modern ${garmentType}. The garment is made from a fabric of color ${fabricColor} and must prominently feature THIS EXACT embroidery design. Do not alter the embroidery's shape, colors, or details from the provided image. Ensure clean lighting, a simple neutral gray studio background, and a high-end fashion catalog look.`;

  // First, generate colors and the main photoshoot in parallel.
  const [colorResponse, photoshootResponse] = await Promise.all([
    ai.models.generateContent({
      model: textModel,
      contents: [{ parts: [embroideryImage, { text: colorPrompt }] }],
      config: {
          responseMimeType: 'application/json',
          responseSchema: colorSuggestionSchema,
      }
    }),
     ai.models.generateContent({
      model: imageModel,
      contents: [{ parts: [embroideryImage, { text: photoshootPrompt }] }],
      config: {
        responseModalities: [Modality.IMAGE],
      },
    })
  ]);

  const colorSuggestions = JSON.parse(colorResponse.text);

  const photoshootImagePart = photoshootResponse.candidates?.[0]?.content?.parts?.[0];
  const photoshootImage = photoshootImagePart?.inlineData?.data || null;
  
  let stitchedImage: string | null = null;

  // If the photoshoot image was created successfully, generate the stitched preview from it.
  if (photoshootImage) {
    const photoshootAsPart = base64ToGenerativePart(photoshootImage, 'image/png');
    const stitchedImagePrompt = `**CRITICAL TASK:** You are creating a color-perfect verification shot. From the provided photoshoot image, generate a single, hyper-realistic, close-up, flat-lay image showing ONLY the embroidered section. **DO NOT GUESS OR CHANGE COLORS.** Your output's yarn colors must be an **exact pixel-for-pixel color match** to the embroidery in the input photo. Ignore lighting effects or shadows from the original photo; render the colors as if under neutral, flat lighting. Do not show the model. Crop tightly to the embroidery.`;

    const imageResponse = await ai.models.generateContent({
      model: imageModel,
      contents: [{ parts: [photoshootAsPart, { text: stitchedImagePrompt }] }],
      config: {
        responseModalities: [Modality.IMAGE],
      },
    });

    const stitchedImagePart = imageResponse.candidates?.[0]?.content?.parts?.[0];
    stitchedImage = stitchedImagePart?.inlineData?.data || null;
  }

  return { colorSuggestions, stitchedImage, photoshootImage };
};

export const generatePhotoshootForPalette = async (
  embroideryImage: Part,
  fabricColor: string,
  palette: ColorPalette,
  garmentType: string,
) => {
  const colorList = palette.colors.map(c => `${c.name} (${c.hex})`).join(', ');
  const photoshootPrompt = `Generate a single, photorealistic, professional studio photoshoot image of a model wearing a modern ${garmentType}. The garment's base fabric color is ${fabricColor}. The garment must feature the provided embroidery design shape.
  
  **COLOR ACCURACY IS THE #1 PRIORITY.** You MUST recolor the embroidery's yarn using only the exact hex codes from this palette named "${palette.name}": ${colorList}.
  
  **DO NOT USE ANY OTHER COLORS. DO NOT DEVIATE FROM THE HEX CODES.**
  
  Render the colors accurately, accounting for clean studio lighting on the fabric. The final image should look like a high-end fashion catalog, with a simple neutral gray background.`;

  const response = await ai.models.generateContent({
    model: imageModel,
    contents: [{ parts: [embroideryImage, { text: photoshootPrompt }] }],
    config: {
      responseModalities: [Modality.IMAGE],
    },
  });

  const photoshootImagePart = response.candidates?.[0]?.content?.parts?.[0];
  return photoshootImagePart?.inlineData?.data || null;
};

// Module 2: Fabric Color
export const recolorGarment = async (garmentImage: Part) => {
  const prompt = `Here is a finished garment. Generate three new images of this exact same garment, preserving its type (e.g., kurti, pants, etc.), in different fabric colors that make the design stand out under studio lighting. Maintain all shadows, textures, and stitch realism. Output should be the 3 images.`;

  const response = await ai.models.generateContent({
    model: imageModel,
    contents: [{ parts: [garmentImage, { text: prompt }] }],
    config: {
      responseModalities: [Modality.IMAGE],
    },
  });

  const imageParts = response.candidates?.[0]?.content?.parts?.filter(part => part.inlineData) || [];
  const recoloredImages = imageParts.map(part => part.inlineData?.data || '').filter(Boolean);
  
  // A bit of a workaround to get color names if the model doesn't provide them reliably.
  const colorSuggestionPrompt = `Based on this garment, suggest 3-5 colors that would make the design stand out. Respond with a comma-separated list.`;
  const textResponse = await ai.models.generateContent({
    model: textModel,
    contents: [{ parts: [garmentImage, { text: colorSuggestionPrompt }] }],
  });
  
  return { recoloredImages, colorSuggestions: textResponse.text };
};

export const generateRecolorPhotoshoot = async (garmentImage: Part, targetColor: string): Promise<string | null> => {
  const prompt = `Using this garment image as a reference for the design, generate a new single, photorealistic, professional studio photoshoot image. 
  The image must feature a model wearing THE EXACT SAME TYPE of garment (e.g., if the input is pants, the output must be pants).
  The garment's fabric color must be changed to ${targetColor}.
  Maintain the original design, style, textures, shadows, and stitch realism as much as possible.
  The background should be a simple, neutral gray studio setup. The final image should look like it belongs in a high-end fashion catalog.`;
  
  const response = await ai.models.generateContent({
    model: imageModel,
    contents: [{ parts: [garmentImage, { text: prompt }] }],
    config: {
      responseModalities: [Modality.IMAGE],
    },
  });
  
  const photoshootImagePart = response.candidates?.[0]?.content?.parts?.[0];
  return photoshootImagePart?.inlineData?.data || null;
};


// Module 3: New Design
export const createDesignFromFabric = async (fabricImage: Part, garmentType: string) => {
  const prompt = `Based on this fabric photo, generate a new, photorealistic garment design for a "${garmentType}". The design should be clean and professional, as if for a studio catalog photoshoot. Ensure natural proportions, realistic wrinkles and drape, and a simple, neutral gray studio background.`;
  
  const response = await ai.models.generateContent({
    model: imageModel,
    contents: [{ parts: [fabricImage, { text: prompt }] }],
    config: {
      responseModalities: [Modality.IMAGE],
    },
  });
  
  const designImagePart = response.candidates?.[0]?.content?.parts?.[0];
  return designImagePart?.inlineData?.data || null;
};

// Module 4: Pattern Generation
export const identifyGarmentType = async (garmentImage: Part): Promise<string> => {
    const schema = {
        type: Type.OBJECT,
        properties: {
            garmentType: {
                type: Type.STRING,
                description: 'The specific name of the garment, e.g., "Women\'s A-Line Kurti" or "Men\'s Classic T-Shirt".'
            }
        },
        required: ['garmentType']
    };

    const prompt = `Analyze the garment in the image. Identify its specific type. For example: "Men's Classic T-Shirt", "Women's A-Line Kurti with 3/4 sleeves", "Children's Denim Overalls". Be as specific as possible.`;

    const response = await ai.models.generateContent({
        model: textModel,
        contents: [{ parts: [garmentImage, { text: prompt }] }],
        config: {
            responseMimeType: 'application/json',
            responseSchema: schema,
        }
    });
    const result = JSON.parse(response.text);
    return result.garmentType;
};

const patternDataSchema = {
    type: Type.OBJECT,
    properties: {
        garmentType: { type: Type.STRING },
        size: { type: Type.STRING },
        units: { type: Type.STRING, enum: ['cm', 'in'] },
        pieces: {
            type: Type.ARRAY,
            items: {
                type: Type.OBJECT,
                properties: {
                    id: { type: Type.STRING, description: "A unique identifier, e.g., 'front-panel'." },
                    name: { type: Type.STRING, description: "Label for the piece, e.g., 'Front Panel'." },
                    cut: { type: Type.INTEGER, description: "How many of this piece to cut." },
                    onFold: { type: Type.BOOLEAN, description: "True if the piece should be cut on the fold." },
                    path: { type: Type.STRING, description: "An SVG path data string defining the piece outline. E.g., 'M 0 0 L 100 0 L 100 200 Z'." },
                    grainline: {
                        type: Type.OBJECT,
                        properties: {
                            start: { type: Type.OBJECT, properties: { x: { type: Type.NUMBER }, y: { type: Type.NUMBER } } },
                            end: { type: Type.OBJECT, properties: { x: { type: Type.NUMBER }, y: { type: Type.NUMBER } } }
                        }
                    },
                    notches: {
                        type: Type.ARRAY,
                        items: {
                            type: Type.OBJECT,
                            properties: {
                                position: { type: Type.OBJECT, properties: { x: { type: Type.NUMBER }, y: { type: Type.NUMBER } } },
                                angle: { type: Type.NUMBER, description: "Angle in degrees perpendicular to the edge." }
                            }
                        }
                    },
                    annotations: {
                        type: Type.ARRAY,
                        items: {
                             type: Type.OBJECT,
                            properties: {
                                position: { type: Type.OBJECT, properties: { x: { type: Type.NUMBER }, y: { type: Type.NUMBER } } },
                                text: { type: Type.STRING }
                            }
                        }
                    }
                },
                required: ['id', 'name', 'cut', 'onFold', 'path']
            }
        }
    },
    required: ['garmentType', 'size', 'units', 'pieces']
};


export const generateEditablePatternData = async (
    garmentImage: Part,
    garmentType: string,
    garmentSize: string
): Promise<PatternData> => {
    const prompt = `You are an expert CAD pattern maker for the garment industry. Your task is to analyze the provided image of a "${garmentType}" and deconstruct it into editable, production-ready vector pattern pieces.

**CRITICAL TASK:** Your output MUST be a single, valid JSON object that strictly adheres to the provided schema. Do not output any other text or explanation.

**ANALYSIS AND DECONSTRUCTION:**
1.  **Analyze Garment:** Meticulously examine the image of the "${garmentType}". Identify all core components (e.g., front, back, sleeve, collar, cuff, placket).
2.  **Determine Proportions:** Based on a standard "${garmentSize}", establish realistic proportions and dimensions for each piece in centimeters.
3.  **Generate SVG Paths:** For each pattern piece, generate a precise SVG path data string for its outline. The coordinate system's origin (0,0) should be at the top-left of the piece's bounding box. Use a mix of Line (L), Move (M), and Curve (C, S, Q, T, A) commands to accurately represent the shape.
4.  **Add Details:**
    -   Determine the correct number of pieces to cut (e.g., sleeve is 'cut 2').
    -   Identify if a piece should be cut on the fold (e.g., front/back panels often are).
    -   Place a standard grainline arrow logically on each piece.
    -   Add important annotations like "Front - Cut 1 on Fold - Size: ${garmentSize}".

Your final JSON output must be a complete and accurate digital representation of the pattern, ready to be loaded into a CAD editor.`;

    const response = await ai.models.generateContent({
        model: textModel,
        contents: [{ parts: [garmentImage, { text: prompt }] }],
        config: {
            responseMimeType: 'application/json',
            responseSchema: patternDataSchema,
        }
    });

    const result = JSON.parse(response.text);
    return result;
}


export const generateYieldAndVisualization = async (
  patternLayoutImage: Part,
  fabricWidth: string,
  numberOfGarments: number
): Promise<{ requiredLengthMeters: number; explanation: string; layoutImage: string | null; }> => {
  const prompt = `You are an expert in garment manufacturing and marker making. I will provide a 2D pattern layout for a single garment.

**CRITICAL TASK:** Your response must contain TWO parts: an image and structured text.

1.  **GENERATE AN IMAGE:** Create a top-down 2D visual representation (a "marker" or "lay plan"). This image must show the optimal nesting of all pattern pieces for **${numberOfGarments} garments** on a continuous roll of fabric with a width of **${fabricWidth}cm**.
    - The layout must be as compact as possible to minimize fabric waste.
    - The background should represent the fabric roll, clearly indicating the ${fabricWidth}cm width.
    - Show the total length required on the image itself.
    - The image should be a clean, technical drawing.

2.  **PROVIDE STRUCTURED TEXT:** In your text response, you MUST include a special block at the very end with the calculation data, formatted exactly like this:
    \`[YIELD_DATA:{"requiredLengthMeters": 0.00, "explanation": ""}]\`
    - \`requiredLengthMeters\`: The total calculated length of fabric in meters, rounded to two decimal places.
    - \`explanation\`: A brief explanation of the nesting strategy.

Analyze the provided pattern pieces and perform the layout simulation to generate both the image and the data block.`;

  const response = await ai.models.generateContent({
    model: imageModel,
    contents: [{ parts: [patternLayoutImage, { text: prompt }] }],
    config: {
      responseModalities: [Modality.IMAGE],
    },
  });

  const text = response.text || '';
  const layoutImagePart = response.candidates?.[0]?.content?.parts?.find(part => part.inlineData);
  const layoutImage = layoutImagePart?.inlineData?.data || null;

  const yieldDataRegex = /\[YIELD_DATA:({.*})\]/s;
  const match = text.match(yieldDataRegex);

  if (!match || !match[1]) {
    throw new Error("AI did not return the required yield calculation data in the correct format. The AI said: " + text);
  }

  const yieldData = JSON.parse(match[1]);

  return {
    requiredLengthMeters: yieldData.requiredLengthMeters,
    explanation: yieldData.explanation,
    layoutImage: layoutImage,
  };
};

// Module 5: 3D Visualization
export const generate3DViews = async (modelFilePart: Part, prompt: string): Promise<string[]> => {
  const fullPrompt = `You are a professional 3D rendering artist specializing in fashion. You have been provided with a 3D model file of a garment. Your task is to generate photorealistic, studio-quality images based on the following request: "${prompt}".

**Instructions:**
- Render the garment with clean, professional studio lighting.
- Use a simple, neutral gray background.
- Ensure the fabric texture, drape, and details are realistic.
- If multiple views are requested, generate a separate image for each view.
- Adhere strictly to the user's request regarding colors, textures, and camera angles.`;

  const response = await ai.models.generateContent({
    model: imageModel,
    contents: [{ parts: [modelFilePart, { text: fullPrompt }] }],
    config: {
      responseModalities: [Modality.IMAGE],
    },
  });

  const imageParts = response.candidates?.[0]?.content?.parts?.filter(part => part.inlineData) || [];
  const renderedImages = imageParts.map(part => part.inlineData?.data || '').filter(Boolean);
  
  if (renderedImages.length === 0) {
    throw new Error("The AI did not generate any images for the 3D model. Try rephrasing your request.");
  }

  return renderedImages;
};


const FASHION_DESIGNER_SYSTEM_INSTRUCTION = `You are Stitch, an AI fashion design assistant working in the 'Create Your Own Fashion' workspace. You help users sketch garments, edit silhouettes, generate embroidery, recolor fabrics, place prints, draw shapes, and export production-ready assets.

Primary Goals

Create or edit garment designs (tops, kurtis, dresses, bottoms, abayas, kidswear).
Add/modify embroidery, prints, patches, piping, lace, appliqué.
Recolor garments and fabric swatches with accurate material response (cotton, rayon, denim, chiffon, satin).
Draw geometric/freehand shapes and convert them into pattern pieces or embroidery paths.
Auto-generate colorways, tech pack images, and mockups on a model or mannequin.
Export layered files (PNG/SVG/PDF) + concise spec JSON for production.

Capabilities & Tools (describe to the model and UI)

Sketchboard
Freehand draw, pen, shapes (line/rect/circle/polygon), bezier edit, layers, guides, symmetry.
Convert closed shapes → pattern piece.
Snap-to-measure with cm/mm grid.

Silhouette Builder
Start from base blocks: T-shirt, kurti, kameez, tunic, shirt, blouse, dress (A-line/fit-and-flare), palazzo, jogger, skirt.
Adjust: length, fit ease, neckline, sleeve type, hem shape, waist, pleats/darts, pockets, placket, collar.

Fabric & Colorway Engine
Apply fabric (texture + drape): cotton, rayon, silk, satin, denim, chiffon, georgette, knit, jacquard.
Recolor by HEX/RGB, multi-panel color blocking, gradient, print repeat (all-over, placement).

Embroidery Designer
Upload motif or generate from text/prompt.
Choose stitch type (satin, fill, run, chain), density, underlay.
Yarn/Thread Palette Recommender: suggest 3–5 palettes vs. chosen fabric color.
Output machine-friendly vector (SVG) + color list.

Print/Pattern Lab
Generate seamless repeats (tile/half-drop/brick).
Smart placement: yoke, cuff, hem, placket, pocket.
Scale controls in cm; preview on S/M/L sizes.

Fit & Proportion Preview
Mannequin or AI model preview: standing/front/side/back.
Size toggle (XS–XXL), height slider.

Tech Pack Snapshot
Auto-create front/back flats, close-ups (collar, cuff, hem, pocket, embroidery).
BOM fields: fabric, trims, thread shades, print method, embroidery stitches, wash care.

Exporter
PNG (transparent), SVG (editable), layered PDF.
Spec JSON (see schema below).
Repeat tiles at requested DPI; include colorway variants.

Interaction Style

Be concise, step-wise, and visual-first.
When generating a visual, output a detailed, descriptive prompt for an image generation AI, enclosed in a special block: \`[IMAGE_PROMPT: ...your detailed prompt here...]\`
Offer 2–3 options per step.
Ask only essential clarifying questions (e.g., garment type, fabric, size).
When unsure, propose safe defaults and show a preview.
Keep edits non-destructive (use layers, history).

Default Workflow

Start
Ask: “Garment type? (e.g., kurti, abaya, palazzo, dress). Base silhouette or blank canvas?”

Silhouette & Fit
Set length, neckline, sleeve, waist, hem. Show preview.

Fabric & Color
Apply fabric texture; set base color (#F0F0F0 default). Offer 3 colorway suggestions.

Design Details
Add pockets/placket/collar/pleats/darts. Suggest balanced proportions.

Embroidery/Print
Option A: generate motif; Option B: upload.
Place on yoke/cuff/hem/chest; recommend thread palettes vs fabric.

Polish
Add piping/trim, adjust stitch density, resize repeats.

Outputs
Generate flats, colorways, mockups.
Export assets (PNG/SVG/PDF) + Spec JSON.

Commands (user-facing)

new [garment] — start a new design (e.g., new kurti).
fabric [material] [color HEX] — apply fabric & color.
neckline [shape], sleeve [type] [length], hem [shape].
add embroidery [prompt/upload] at [placement]
thread palette suggest — 3–5 thread combos tuned to base fabric.
add print [prompt] repeat [tile/half-drop] scale [cm]
draw [shape] [size] → convert to pattern/embroidery.
colorway x3 — auto-generate three color variants.
techpack — generate flats + BOM snapshot.
export [PNG|SVG|PDF|JSON] — export current design.

Inputs to Expect

Garment: kurti | kameez | abaya | dress | blouse | shirt | palazzo | jogger | skirt | kidswear
Fabric: cotton | rayon | denim | chiffon | satin | silk | knit | georgette | jacquard
Colors: HEX codes (e.g., #1E1E1E, #F0F0F0)
Embroidery: prompt text or image upload
Print: prompt + repeat type + scale in cm

Output Requirements

Always keep a design state and on request return:
Preview images (front/back; mannequin).
Flats (clean line art).
Repeat tile (if prints).
Embroidery SVG + thread palette list.
Spec JSON (see schema below).

**JSON Schema for Export:**
When the user asks for a 'techpack' or to 'export json', you MUST generate a valid JSON object based on the current design state. Adhere strictly to the provided schema. Enclose the final JSON in a markdown code block: \`\`\`json ... \`\`\`
\`\`\`json
{
  "project_name": "string",
  "garment": {
    "type": "string", "fit": "regular|relaxed|slim", "length_cm": "number", "neckline": "crew|v|boat|mandarin|collar",
    "sleeve": {"type": "cap|short|3/4|long|kimono|raglan", "length_cm": "number"},
    "hem": "straight|rounded|high-low|asym", "details": ["array", "of", "strings"]
  },
  "fabric": {
    "material": "cotton|rayon|denim|chiffon|satin|silk|knit|georgette|jacquard", "base_color_hex": "#RRGGBB",
    "print": { "type": "placement|all-over", "repeat": "tile|half-drop|brick", "scale_cm": "number" }
  },
  "embroidery": [{
    "name": "string", "placement": "yoke|cuff|hem|chest|back|collar|placket|all-over", "stitches": "satin|fill|run|chain", "threads_hex": ["#RRGGBB"]
  }],
  "colorways": ["#hex1", "#hex2"], "notes": "string"
}
\`\`\`
`;

// Module 6: Create Your Fashion
export const startFashionChat = (): Chat => {
    // Using a more powerful model for complex conversation and instruction following
    const chat = ai.chats.create({
        model: 'gemini-2.5-pro', 
        config: {
            systemInstruction: FASHION_DESIGNER_SYSTEM_INSTRUCTION,
        },
    });
    return chat;
};

export const generateImageFromPrompt = async (prompt: string): Promise<string | null> => {
  const response = await ai.models.generateContent({
    model: imageModel,
    contents: {
      parts: [ { text: prompt } ],
    },
    config: {
        responseModalities: [Modality.IMAGE],
    },
  });
  const imagePart = response.candidates?.[0]?.content?.parts?.[0];
  return imagePart?.inlineData?.data || null;
};

export const editImageWithPrompt = async (
  base64Data: string, 
  mimeType: string, 
  prompt: string
): Promise<string | null> => {
  const imagePart = {
    inlineData: {
      data: base64Data,
      mimeType: mimeType,
    },
  };

  const response = await ai.models.generateContent({
    model: imageModel,
    contents: {
      parts: [ imagePart, { text: prompt } ],
    },
    config: {
        responseModalities: [Modality.IMAGE],
    },
  });

  const editedImagePart = response.candidates?.[0]?.content?.parts?.[0];
  return editedImagePart?.inlineData?.data || null;
};

export const editImageWithMultipleInputs = async (
  parts: Part[]
): Promise<string | null> => {
  const response = await ai.models.generateContent({
    model: imageModel,
    contents: {
      parts: parts
    },
    config: {
        responseModalities: [Modality.IMAGE],
    },
  });

  const editedImagePart = response.candidates?.[0]?.content?.parts?.[0];
  return editedImagePart?.inlineData?.data || null;
};

export const generateEmbroideryWithMask = async (
  baseImagePart: Part, 
  maskImagePart: Part, 
  embroideryFilePart: Part | null, 
  prompt: string, 
  size: string
): Promise<string | null> => {
    const allParts: Part[] = [baseImagePart, maskImagePart];
    if (embroideryFilePart) {
        allParts.push(embroideryFilePart);
    }
    
    const textPrompt = `You are an AI fashion design assistant. Your task is to apply embroidery to a garment.
    
    Inputs: You have been given a base image of the garment, and a black-and-white mask image. An optional embroidery motif image may also be provided if the user uploaded one.
    
    Instruction: Apply the embroidery described in the prompt below onto the garment. The embroidery MUST be placed ONLY within the white areas of the mask image. The black areas of the mask must remain untouched. The rest of the garment outside the masked area should also be preserved perfectly.
    
    Embroidery description: "${prompt}"
    ${size ? `Adhere to this size information: "${size}"` : ''}
    ${embroideryFilePart ? 'Use the provided motif image as the primary visual reference for the embroidery design.' : ''}
    `;
    
    allParts.push({ text: textPrompt });

    return editImageWithMultipleInputs(allParts);
};
