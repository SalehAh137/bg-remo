// DOM Elements
const dropZone = document.getElementById('drop-zone');
const fileInput = document.getElementById('file-input');
const uploadBtn = document.getElementById('upload-btn');
const processingView = document.getElementById('processing-view');
const resultView = document.getElementById('result-view');
const originalPreview = document.getElementById('original-preview');
const resultPreview = document.getElementById('result-preview');
const resetBtn = document.getElementById('reset-btn');
const downloadBtn = document.getElementById('download-btn');
const progressText = document.getElementById('progress-text');

// Pre-filled Hugging Face Token (from user)
const hfToken = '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';

// State
let resultBlob = null;

// Event Listeners
fileInput.addEventListener('change', handleFileSelect);
resetBtn.addEventListener('click', resetApp);

// Drag & Drop
dropZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropZone.classList.add('drag-over');
});

dropZone.addEventListener('dragleave', () => {
    dropZone.classList.remove('drag-over');
});

dropZone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropZone.classList.remove('drag-over');
    const files = e.dataTransfer.files;
    if (files.length > 0) {
        processImage(files[0]);
    }
});

function handleFileSelect(e) {
    if (e.target.files.length > 0) {
        processImage(e.target.files[0]);
    }
}

async function processImage(file) {
    if (!file.type.startsWith('image/')) {
        alert('❌ Please select a valid image file.');
        return;
    }

    // Show processing view
    dropZone.classList.add('hidden');
    processingView.classList.remove('hidden');
    progressText.innerText = "Optimizing image...";

    // Set original preview
    const originalUrl = URL.createObjectURL(file);
    originalPreview.src = originalUrl;

    try {
        // Resize image to speed up upload (Max 1280px)
        const resizedBlob = await resizeImage(file, 1280);
        
        progressText.innerText = "Removing background... (0s)";
        let seconds = 0;
        const timer = setInterval(() => {
            seconds++;
            progressText.innerText = `Removing background... (${seconds}s)`;
        }, 1000);

        // Call Hugging Face Inference API
        const response = await fetch(
            "https://api-inference.huggingface.co/models/briaai/RMBG-1.4",
            {
                headers: { 
                    "Authorization": `Bearer ${hfToken}`,
                    "Content-Type": "application/octet-stream",
                    "x-wait-for-model": "true"
                },
                method: "POST",
                body: resizedBlob,
            }
        );

        clearInterval(timer);

        if (!response.ok) {
            const errData = await response.json().catch(() => ({}));
            if (response.status === 503) {
                progressText.innerText = "Warming up AI... retrying in 5s";
                setTimeout(() => processImage(file), 5000);
                return;
            }
            throw new Error(errData.error || `HTTP ${response.status}`);
        }

        const blob = await response.blob();
        
        // Show result
        resultBlob = blob;
        const resultUrl = URL.createObjectURL(blob);
        resultPreview.src = resultUrl;
        
        // Setup download button
        downloadBtn.href = resultUrl;
        downloadBtn.download = `bg-removed-${file.name.split('.')[0]}.png`;

        // Switch views
        processingView.classList.add('hidden');
        resultView.classList.remove('hidden');
    } catch (error) {
        console.error('Error:', error);
        alert('❌ Error: ' + error.message);
        resetApp();
    }
}

function resetApp() {
    fileInput.value = '';
    resultBlob = null;
    dropZone.classList.remove('hidden');
    processingView.classList.add('hidden');
    resultView.classList.add('hidden');
    
    // Revoke URLs to free memory
    if (originalPreview.src && originalPreview.src.startsWith('blob:')) URL.revokeObjectURL(originalPreview.src);
    if (resultPreview.src && resultPreview.src.startsWith('blob:')) URL.revokeObjectURL(resultPreview.src);
}

// Image Resizing Utility
function resizeImage(file, maxDimension) {
    return new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = (e) => {
            const img = new Image();
            img.onload = () => {
                const canvas = document.createElement('canvas');
                let width = img.width;
                let height = img.height;

                if (width > height) {
                    if (width > maxDimension) {
                        height *= maxDimension / width;
                        width = maxDimension;
                    }
                } else {
                    if (height > maxDimension) {
                        width *= maxDimension / height;
                        height = maxDimension;
                    }
                }

                canvas.width = width;
                canvas.height = height;
                const ctx = canvas.getContext('2d');
                ctx.drawImage(img, 0, 0, width, height);

                canvas.toBlob((blob) => {
                    resolve(blob);
                }, 'image/jpeg', 0.9);
            };
            img.src = e.target.result;
        };
        reader.readAsDataURL(file);
    });
}
