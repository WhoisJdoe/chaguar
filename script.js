class GridProcessor {
    constructor() {
        this.originalMatrix = null;
        this.targetMatrix = null;
        this.sequence = null;
        this.currentImage = null;
        
        this.initializeEventListeners();
        this.updateStatusInfo();
    }

    initializeEventListeners() {
        // File input
        const imageInput = document.getElementById('imageInput');
        const uploadLabel = document.querySelector('.upload-label');
        
        imageInput.addEventListener('change', (e) => this.handleImageUpload(e));
        
        // Drag and drop
        uploadLabel.addEventListener('dragover', (e) => {
            e.preventDefault();
            uploadLabel.classList.add('dragover');
        });
        
        uploadLabel.addEventListener('dragleave', () => {
            uploadLabel.classList.remove('dragover');
        });
        
        uploadLabel.addEventListener('drop', (e) => {
            e.preventDefault();
            uploadLabel.classList.remove('dragover');
            const files = e.dataTransfer.files;
            if (files.length > 0) {
                this.processImageFile(files[0]);
            }
        });

        // Control inputs
        const thresholdInput = document.getElementById('threshold');
        const thresholdValue = document.getElementById('thresholdValue');
        thresholdInput.addEventListener('input', () => {
            thresholdValue.textContent = thresholdInput.value;
            // Reprocess immediately if an image is present
            if (this.currentImage) {
                this.processImage();
            } else {
                this.updateStatusInfo();
            }
        });
        document.getElementById('targetRows').addEventListener('input', () => this.updateStatusInfo());
        document.getElementById('targetCols').addEventListener('input', () => this.updateStatusInfo());
        document.getElementById('fillPolicy').addEventListener('change', () => this.updateStatusInfo());

        // Verify alignment toggle
        const verify = document.getElementById('verifyAlignment');
        if (verify) {
            verify.addEventListener('change', () => {
                if (this.originalMatrix) {
                    this.visualizeGrids();
                }
            });
        }

        // Process button
        document.getElementById('processBtn').addEventListener('click', () => this.processImage());

        // Export buttons
        document.getElementById('downloadCSV').addEventListener('click', () => this.downloadCSV());
        document.getElementById('downloadPNG').addEventListener('click', () => this.downloadPNG());
        document.getElementById('downloadTXT').addEventListener('click', () => this.downloadTXT());
    }

    handleImageUpload(event) {
        const file = event.target.files[0];
        if (file) {
            this.processImageFile(file);
        }
    }

    processImageFile(file) {
        // Validate file type
        if (!file.type || !file.type.startsWith('image/')) {
            this.showError('Please upload an image file (PNG/JPG/SVG).');
            return;
        }
    
        const reader = new FileReader();
        reader.onload = (e) => {
            this.currentImage = new Image();
            this.currentImage.onload = () => {
                document.getElementById('processBtn').disabled = false;
                this.hideError();
                this.updateUploadLabel(file.name);
            };
            this.currentImage.src = e.target.result;
        };
        reader.readAsDataURL(file);
    }

    updateUploadLabel(filename) {
        const uploadContent = document.querySelector('.upload-content');
        uploadContent.innerHTML = `
            <span class="upload-icon">✓</span>
            <span>Image loaded: ${filename}</span>
            <span class="upload-hint">Click to change image</span>
        `;
    }

    async processImage() {
        if (!this.currentImage) {
            this.showError('Please upload an image first.');
            return;
        }

        try {
            // Show loading state
            const processBtn = document.getElementById('processBtn');
            const originalText = processBtn.textContent;
            processBtn.innerHTML = 'Processing... <span class="loading"></span>';
            processBtn.disabled = true;

            // Get parameters
            const threshold = parseInt(document.getElementById('threshold').value);
            const sourceRows = parseInt(document.getElementById('sourceRows').value);
            const sourceCols = parseInt(document.getElementById('sourceCols').value);

            // Process image
            await this.binarizeAndSample(threshold, sourceRows, sourceCols);
            this.linearizeMatrix();
            this.remapToTarget();
            this.visualizeGrids();
            this.updateStatusInfo();

            // Show results
            document.getElementById('visualizationSection').style.display = 'block';
            document.getElementById('exportSection').style.display = 'block';

            // Reset button
            processBtn.textContent = originalText;
            processBtn.disabled = false;

            this.hideError();

        } catch (error) {
            console.error('Processing error:', error);
            this.showError('Error processing image: ' + error.message);
            
            // Reset button
            const processBtn = document.getElementById('processBtn');
            processBtn.textContent = 'Process Image';
            processBtn.disabled = false;
        }
    }

    async binarizeAndSample(threshold, sourceRows, sourceCols) {
        // Pixel-perfect sampling: sample natural image into an exact sourceRows×sourceCols grid
        return new Promise((resolve) => {
            const canvas = document.createElement('canvas');
            const ctx = canvas.getContext('2d');

            // Disable smoothing and enforce natural orientation
            ctx.imageSmoothingEnabled = false;
            if (ctx.imageSmoothingQuality) ctx.imageSmoothingQuality = 'low';
            ctx.setTransform(1, 0, 0, 1, 0, 0);

            // Use natural image dimensions to avoid CSS scaling issues
            const srcW = this.currentImage.naturalWidth || this.currentImage.width;
            const srcH = this.currentImage.naturalHeight || this.currentImage.height;

            // Render the image at its natural size (no scaling)
            canvas.width = srcW;
            canvas.height = srcH;
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            ctx.drawImage(this.currentImage, 0, 0, srcW, srcH);

            // Compute cell size for exact division
            const cellW = srcW / sourceCols;
            const cellH = srcH / sourceRows;

            // Build binary matrix top→bottom, left→right
            this.originalMatrix = [];
            for (let r = 0; r < sourceRows; r++) {
                this.originalMatrix[r] = [];
                for (let c = 0; c < sourceCols; c++) {
                    const x = Math.floor(c * cellW);
                    const y = Math.floor(r * cellH);
                    const w = Math.ceil(cellW);
                    const h = Math.ceil(cellH);
                    const data = ctx.getImageData(x, y, w, h).data;
                    // Average grayscale over the cell
                    let sum = 0;
                    for (let i = 0; i < data.length; i += 4) {
                        sum += (data[i] + data[i + 1] + data[i + 2]) / 3;
                    }
                    const avg = sum / (data.length / 4);
                    this.originalMatrix[r][c] = avg < threshold ? 1 : 0; // 1 = black, 0 = white
                }
            }

            resolve();
        });
    }

    linearizeMatrix() {
        if (!this.originalMatrix) {
            throw new Error('No matrix to linearize');
        }

        this.sequence = [];
        const rows = this.originalMatrix.length;
        const cols = this.originalMatrix[0].length;

        // Linearize original matrix (rows top→bottom, cols left→right)
        for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
                this.sequence.push(this.originalMatrix[r][c]);
            }
        }
    }

    remapToTarget() {
        const targetRows = parseInt(document.getElementById('targetRows').value);
        const targetCols = parseInt(document.getElementById('targetCols').value);
        const fillPolicy = document.getElementById('fillPolicy').value;
    
        if (targetRows * targetCols < 1) {
            throw new Error('Target grid must have at least 1 cell');
        }
    
        // Initialize target matrix
        this.targetMatrix = [];
        for (let r = 0; r < targetRows; r++) {
            this.targetMatrix[r] = new Array(targetCols).fill(0);
        }
    
        let seqIndex = 0;
        const maxNeeded = targetRows * targetCols;
        let done = false;
    
        // Fill target matrix (rows top→bottom, cols left→right)
        for (let r = 0; r < targetRows && !done; r++) {
            for (let c = 0; c < targetCols; c++) {
                let value = 0;
                if (fillPolicy === 'truncate') {
                    if (seqIndex >= this.sequence.length || seqIndex >= maxNeeded) { done = true; break; }
                    value = this.sequence[seqIndex];
                } else if (fillPolicy === 'pad') {
                    value = seqIndex < this.sequence.length ? this.sequence[seqIndex] : 0;
                } else if (fillPolicy === 'wrap') {
                    const wrappedIndex = seqIndex % this.sequence.length;
                    value = this.sequence[wrappedIndex];
                }
                this.targetMatrix[r][c] = value;
                seqIndex++;
            }
        }
    
        // Update target grid title and show QA panel
        document.getElementById('targetGridTitle').textContent = `${targetRows}×${targetCols}`;
        document.getElementById('qaSection').style.display = 'block';
    }
    
    visualizeGrids() {
        this.renderGrid('originalGrid', this.originalMatrix, 'original');
        this.renderGrid('targetGrid', this.targetMatrix, 'target');
        this.attachQaHandlers();
    }
    
    renderGrid(containerId, matrix, gridType) {
        const container = document.getElementById(containerId);
        container.innerHTML = '';

        if (!matrix || matrix.length === 0) return;

        const rows = matrix.length;
        const cols = matrix[0].length;

        // Calculate cell size based on container and grid dimensions
        const maxSize = gridType === 'original' ? 400 : 500;
        const cellSize = Math.min(maxSize / Math.max(rows, cols), 8);

        container.style.width = `${cols * cellSize}px`;
        container.style.height = `${rows * cellSize}px`;
        container.style.display = 'grid';
        container.style.gridTemplateColumns = `repeat(${cols}, ${cellSize}px)`;
        container.style.gridTemplateRows = `repeat(${rows}, ${cellSize}px)`;

        // Apply alignment verification gridlines if enabled
        const verify = document.getElementById('verifyAlignment');
        if (verify && verify.checked) {
            container.classList.add('verify');
        } else {
            container.classList.remove('verify');
        }

        for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
                const cell = document.createElement('div');
                cell.className = `grid-cell ${matrix[r][c] ? 'black' : 'white'}`;
                cell.style.width = `${cellSize}px`;
                cell.style.height = `${cellSize}px`;
                cell.dataset.row = r;
                cell.dataset.col = c;

                // Add tooltip for target grid
                if (gridType === 'target') {
                    const sequenceIndex = this.getSequenceIndex(r + 1, c + 1, rows, cols);
                    cell.addEventListener('mouseenter', (e) => {
                        this.showTooltip(e, `Row: ${r + 1}, Col: ${c + 1}, Sequence: ${sequenceIndex}`);
                    });
                    cell.addEventListener('mouseleave', () => {
                        this.hideTooltip();
                    });
                }

                container.appendChild(cell);
            }
        }

        // If original grid, also render a magnified first-row preview
        if (gridType === 'original') {
            const preview = document.getElementById('firstRowPreview');
            if (preview) {
                preview.innerHTML = '';
                for (let c = 0; c < cols; c++) {
                    const cell = document.createElement('div');
                    cell.className = `cell ${matrix[0][c] ? 'black' : 'white'}`;
                    preview.appendChild(cell);
                }
            }
        }
    }
    
    attachQaHandlers() {
        const highlightBtn = document.getElementById('qaHighlightBtn');
        const mapOrigBtn = document.getElementById('qaMapOrigBtn');
        const qaResults = document.getElementById('qaResults');
    
        if (!highlightBtn || !mapOrigBtn) return;
    
        highlightBtn.onclick = () => {
            const k = parseInt(document.getElementById('qaSeqIndex').value);
            const targetCols = parseInt(document.getElementById('targetCols').value);
            const targetRows = parseInt(document.getElementById('targetRows').value);
            if (!k || k < 1 || k > targetRows * targetCols) {
                qaResults.textContent = `k must be between 1 and ${targetRows * targetCols}`;
                return;
            }
            const row = Math.ceil(k / targetCols);
            const col = ((k - 1) % targetCols) + 1;
            qaResults.textContent = `k=${k} → target row=${row}, col=${col} (left→right)`;
            this.highlightTargetCell(row, col);
        };
    
        mapOrigBtn.onclick = () => {
            const r = parseInt(document.getElementById('qaOrigRow').value);
            const c = parseInt(document.getElementById('qaOrigCol').value);
            const srcCols = this.originalMatrix ? this.originalMatrix[0].length : 80;
            const srcRows = this.originalMatrix ? this.originalMatrix.length : 80;
            if (!r || !c || r < 1 || r > srcRows || c < 1 || c > srcCols) {
                qaResults.textContent = `Original (row, col) must be within 1..${srcRows}, 1..${srcCols}`;
                return;
            }
            const k = (r - 1) * srcCols + c;
            const row2 = Math.ceil(k / targetCols);
            const col2 = ((k - 1) % targetCols) + 1;
            qaResults.textContent = `Original (r=${r}, c=${c}) → k=${k} → target (row=${row2}, col=${col2})`;
            this.highlightTargetCell(row2, col2);
        };
    }
    
    highlightTargetCell(row1, col1) {
        const targetContainer = document.getElementById('targetGrid');
        const targetCols = parseInt(document.getElementById('targetCols').value);
        const index = (row1 - 1) * targetCols + (col1 - 1);
        const cells = targetContainer.querySelectorAll('.grid-cell');
        cells.forEach(el => el.classList.remove('selected'));
        const el = cells[index];
        if (el) el.classList.add('selected');
    }

    getSequenceIndex(row, col, totalRows, totalCols) {
        // Left→right within row, 1-based
        return (row - 1) * totalCols + col;
    }

    showTooltip(event, text) {
        const tooltip = document.getElementById('tooltip');
        tooltip.textContent = text;
        tooltip.style.left = `${event.pageX + 10}px`;
        tooltip.style.top = `${event.pageY - 30}px`;
        tooltip.classList.add('show');
    }

    hideTooltip() {
        document.getElementById('tooltip').classList.remove('show');
    }

    updateStatusInfo() {
        const sequenceLength = this.sequence ? this.sequence.length : 6400;
        const targetRows = parseInt(document.getElementById('targetRows').value) || 100;
        const targetCols = parseInt(document.getElementById('targetCols').value) || 50;
        const targetCells = targetRows * targetCols;
        const used = Math.min(sequenceLength, targetCells);
        const discarded = Math.max(0, sequenceLength - targetCells);

        document.getElementById('sequenceLength').textContent = `Sequence length: ${sequenceLength}`;
        document.getElementById('targetCells').textContent = `Target cells: ${targetCells}`;
        document.getElementById('usedCells').textContent = `Used: ${used}`;
        document.getElementById('discardedCells').textContent = `Discarded: ${discarded}`;
    }

    downloadCSV() {
        if (!this.targetMatrix) {
            this.showError('No target grid to export. Please process an image first.');
            return;
        }

        const targetRows = this.targetMatrix.length;
        const targetCols = this.targetMatrix[0].length;
        const includeHeader = document.getElementById('csvHeader').checked;
        
        let csvContent = '';
        
        if (includeHeader) {
            const headers = Array.from({length: targetCols}, (_, i) => `col_${i + 1}`);
            csvContent += headers.join(',') + '\n';
        }
        
        for (let r = 0; r < targetRows; r++) {
            const row = this.targetMatrix[r].join(',');
            csvContent += row + '\n';
        }
        
        const filename = `grid_target_${targetRows}x${targetCols}_l2r_t2b.csv`;
        this.downloadFile(csvContent, filename, 'text/csv');
    }

    downloadPNG() {
        if (!this.targetMatrix) {
            this.showError('No target grid to export. Please process an image first.');
            return;
        }

        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        
        const rows = this.targetMatrix.length;
        const cols = this.targetMatrix[0].length;
        const cellSize = 10; // Larger cells for PNG export
        
        canvas.width = cols * cellSize;
        canvas.height = rows * cellSize;
        
        for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
                ctx.fillStyle = this.targetMatrix[r][c] ? '#000000' : '#ffffff';
                ctx.fillRect(c * cellSize, r * cellSize, cellSize, cellSize);
            }
        }
        
        canvas.toBlob((blob) => {
            const filename = `grid_target_${rows}x${cols}_l2r_t2b.png`;
            this.downloadBlob(blob, filename);
        });
    }

    downloadTXT() {
        if (!this.sequence) {
            this.showError('No sequence to export. Please process an image first.');
            return;
        }

        const header = `Grid Sequence Export\nOrder: left→right within each row, rows go top→bottom\nOriginal grid: 80×80 (6400 cells)\nSequence length: ${this.sequence.length}\nGenerated: ${new Date().toISOString()}\n\nSequence data (0=white, 1=black):\n`;
        const sequenceText = this.sequence.join('');
        const content = header + sequenceText;
        this.downloadFile(content, 'grid_sequence_l2r_t2b.txt', 'text/plain');
    }

    downloadFile(content, filename, mimeType) {
        const blob = new Blob([content], { type: mimeType });
        this.downloadBlob(blob, filename);
    }

    downloadBlob(blob, filename) {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    }

    showError(message) {
        const errorDiv = document.getElementById('errorMessage');
        errorDiv.textContent = message;
        errorDiv.classList.add('show');
    }

    hideError() {
        const errorDiv = document.getElementById('errorMessage');
        errorDiv.classList.remove('show');
    }

    // Validation method for testing
    validateSequenceMapping() {
        if (!this.targetMatrix) return false;
        const targetCols = parseInt(document.getElementById('targetCols').value);
        const k = 26;
        const expectedRow = Math.ceil(k / targetCols);
        const expectedCol = ((k - 1) % targetCols) + 1; // leftmost when targetCols=25
        console.log(`Validation: k=${k} → row=${expectedRow}, col=${expectedCol}`);
        return expectedRow === 2 && expectedCol === 1;
    }
}

// Initialize the application
document.addEventListener('DOMContentLoaded', () => {
    window.gridProcessor = new GridProcessor();
    
    // Run validation check
    console.log('Grid Processor initialized');
    console.log('Validation formula check:', window.gridProcessor.validateSequenceMapping());
});