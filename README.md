# Grid Image Processor

A web-based system that processes black-and-white grid images, binarizes them into boolean matrices, and remaps them into configurable target grids with a specific traversal order.

## Features

### 1. Image Upload & Processing
- Upload PNG/JPG images representing 80×80 black/white grids
- Configurable binarization threshold (0-255, default: 128)
- Advanced source grid size configuration (default: 80×80)
- Automatic image resizing and sampling to exact grid dimensions

### 2. Grid Configuration
- **Target Rows**: Configurable output grid height (default: 100)
- **Target Columns**: Configurable output grid width (default: 50)
- **Fill Policy**: Three options for handling sequence length mismatches:
  - **Truncate**: Use only the first target_rows × target_cols items
  - **Pad with 0s**: Fill remaining cells with zeros if sequence is shorter
  - **Wrap-around**: Cycle through sequence if target grid is larger

### 3. Traversal Order (Fixed)
The system uses a consistent traversal order for both linearization and remapping:
- **Rows**: Top to bottom (1 → 80, then 1 → target_rows)
- **Columns**: Left to right within each row (1 → 80, then 1 → target_cols)

### 4. Sequence Mapping Formula
For any 1-based sequence index `k` in the target grid:
- `row = ceil(k / target_cols)`
- `col = ((k - 1) mod target_cols) + 1`

**Example**: Position 51 with 50 columns → row 2, column 1 (first cell from left)

### 5. Visualization
- Side-by-side display of original 80×80 grid and target grid
- Interactive hover tooltips showing row, column, and sequence index
- Real-time status information showing sequence length, target cells, used cells, and discarded cells

### 6. Export Options
- **CSV**: Target grid data with optional header row
- **PNG**: Visual representation of target grid
- **TXT**: Complete sequence data with metadata

## Usage

1. **Upload Image**: Click the upload area or drag-and-drop a PNG/JPG file
2. **Configure Settings**: Adjust threshold, target dimensions, and fill policy as needed
3. **Process**: Click "Process Image" to generate the target grid
4. **Visualize**: Review the side-by-side grid comparison
5. **Export**: Download results in your preferred format

## Technical Implementation

### Image Processing
- Canvas-based image manipulation for precise pixel control
- Luminance-based grayscale conversion (0.299×R + 0.587×G + 0.114×B)
- Deterministic thresholding for consistent binarization

### Grid Algorithms
- **Linearization**: Converts 2D matrix to 1D sequence using left-to-right, top-to-bottom order
- **Remapping**: Fills target grid using the same traversal order with configurable policies
- **Validation**: Built-in checks ensure correct sequence position mapping

### Performance Features
- Efficient grid rendering with dynamic cell sizing
- Responsive design for various screen sizes
- Client-side processing for privacy and speed

## File Structure

```
├── index.html          # Main application interface
├── styles.css          # Modern, responsive styling
├── script.js           # Core processing logic
└── README.md          # This documentation
```

## Browser Compatibility

- Modern browsers with Canvas API support
- File API for image uploads
- Blob API for downloads

## Validation

The system includes built-in validation to ensure:
- Correct sequence position mapping (tested with position 51 → row 2, column 50)
- Accurate cell counting and status reporting
- Proper handling of all fill policies
- Consistent traversal order implementation

## Example Workflow

1. Upload an 80×80 black/white grid image
2. Set threshold to 128 (default)
3. Configure target grid to 100×50 (default)
4. Select "Truncate" fill policy (default)
5. Process image to generate 5000-cell target grid
6. Export as CSV: `grid_target_100x50_l2r_t2b.csv`

The system will use the first 5000 items from the 6400-item sequence, discarding the last 1400 entries as expected.