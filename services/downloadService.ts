export const downloadImage = (imageUrl: string, fileName: string, format: 'png' | 'jpeg') => {
    // For direct PNG downloads if the source is already a PNG data URL
    if (format === 'png' && imageUrl.startsWith('data:image/png')) {
        const a = document.createElement('a');
        a.href = imageUrl;
        a.download = `${fileName}.png`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(a.href);
        return;
    }

    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.src = imageUrl;
    image.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = image.naturalWidth;
        canvas.height = image.naturalHeight;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        
        // Fill background with white for JPG to avoid black background on transparent PNGs
        if (format === 'jpeg') {
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
        }
        
        ctx.drawImage(image, 0, 0);

        const mimeType = `image/${format}`;
        const dataUrl = canvas.toDataURL(mimeType, format === 'jpeg' ? 0.9 : undefined);
        
        const a = document.createElement('a');
        a.href = dataUrl;
        a.download = `${fileName}.${format}`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(a.href);
    };
    image.onerror = () => {
        console.error("Failed to load image for download conversion.");
    }
};
