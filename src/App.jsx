
import { useRef, useState } from "react";
import { createWorker } from "tesseract.js";
import "./App.css";

function App() {
  const [imageUrl, setImageUrl] = useState("");
  const [text, setText] = useState("");
  const [box, setBox] = useState({
    left: 25, top: 35, width: 45, height: 20,
  });
  const [textColor, setTextColor] = useState("#111111");
  const [backgroundColor, setBackgroundColor] = useState("#ffffff");
  const [fontSize, setFontSize] = useState(24);
  const [selected, setSelected] = useState(false);
  const [detectedWords, setDetectedWords] = useState([]);
  const [selectedWord, setSelectedWord] = useState(null);
  const [scanning, setScanning] = useState(false);
  const [progress, setProgress] = useState(0);

  const containerRef = useRef(null);
  const imageRef = useRef(null);
  const dragRef = useRef(null);

  function handleUpload(event) {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      alert("Please select an image file.");
      return;
    }

    const newUrl = URL.createObjectURL(file);
    setImageUrl((oldUrl) => {
      if (oldUrl) URL.revokeObjectURL(oldUrl);
      return newUrl;
    });

    setText("");
    setDetectedWords([]);
    setSelectedWord(null);
    setSelected(false);
  }

  async function detectText() {
    if (!imageUrl || scanning) return;

    setScanning(true);
    setProgress(0);
    setDetectedWords([]);
    setSelectedWord(null);

    let worker;

    try {
      worker = await createWorker("eng", 1, {
        logger: (message) => {
          if (message.status === "recognizing text") {
            setProgress(Math.round(message.progress * 100));
          }
        },
      });

      const result = await worker.recognize(imageUrl, {}, {
  text: true,
  blocks: true,
});
     console.log("DATA KEYS:", Object.keys(result.data));
console.log("RECOGNIZED TEXT:", result.data.text);
console.log("WORD DATA:", result.data.words);
console.log("BLOCK DATA:", result.data.blocks);
console.log("BLOCK JSON:", JSON.stringify(result.data.blocks, null, 2));
const words = (result.data.blocks || [])
  .flatMap((block) =>
    (block.paragraphs || []).flatMap((paragraph) =>
      (paragraph.lines || []).flatMap((line) =>
        line.words || []
      )
    )
  )
  .filter((word) => word.text?.trim() && word.confidence >= 30)
  .map((word, index) => ({
    id: index,
    text: word.text,
    left: (word.bbox.x0 / imageRef.current.naturalWidth) * 100,
    top: (word.bbox.y0 / imageRef.current.naturalHeight) * 100,
    width:
      ((word.bbox.x1 - word.bbox.x0) /
        imageRef.current.naturalWidth) * 100,
    height:
      ((word.bbox.y1 - word.bbox.y0) /
        imageRef.current.naturalHeight) * 100,
  }));

      setDetectedWords(words);

      if (words.length === 0) {
        alert("No readable text was detected. Try a clearer image.");
      }
    }  catch (error) {
  console.error("OCR ERROR DETAILS:", error);
  alert("OCR Error: " + error.message);
} finally {
      if (worker) await worker.terminate();
      setScanning(false);
    }
  }

  function selectWord(word) {
    setSelectedWord(word.id);
    setText(word.text);
    setBox({
      left: word.left,
      top: word.top,
      width: Math.max(word.width, 5),
      height: Math.max(word.height, 8),
    });
    setSelected(true);
  }

  function startAction(event, type) {
    event.preventDefault();
    event.stopPropagation();

    const container = containerRef.current;
    if (!container) return;

    const rect = container.getBoundingClientRect();

    dragRef.current = {
      type,
      startX: event.clientX,
      startY: event.clientY,
      startBox: { ...box },
      containerWidth: rect.width,
      containerHeight: rect.height,
    };

    setSelected(true);
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function handlePointerMove(event) {
    const action = dragRef.current;
    if (!action) return;

    const dx =
      ((event.clientX - action.startX) / action.containerWidth) * 100;
    const dy =
      ((event.clientY - action.startY) / action.containerHeight) * 100;

    if (action.type === "move") {
      setBox({
        ...action.startBox,
        left: Math.max(
          0,
          Math.min(100 - action.startBox.width, action.startBox.left + dx)
        ),
        top: Math.max(
          0,
          Math.min(100 - action.startBox.height, action.startBox.top + dy)
        ),
      });
    }

    if (action.type === "resize") {
      setBox({
        ...action.startBox,
        width: Math.max(
          5,
          Math.min(100 - action.startBox.left, action.startBox.width + dx)
        ),
        height: Math.max(
          8,
          Math.min(100 - action.startBox.top, action.startBox.height + dy)
        ),
      });
    }
  }

  function stopAction() {
    dragRef.current = null;
  }

  function addTextBox() {
    setSelectedWord(null);
    setText("New text");
    setBox({ left: 25, top: 35, width: 45, height: 20 });
    setSelected(true);
  }

  function downloadImage() {
    const image = imageRef.current;
    const container = containerRef.current;

    if (!image || !container || !image.complete) {
      alert("Please wait for the image to load.");
      return;
    }

    const canvas = document.createElement("canvas");
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.drawImage(image, 0, 0);

    const x = (box.left / 100) * canvas.width;
    const y = (box.top / 100) * canvas.height;
    const width = (box.width / 100) * canvas.width;
    const height = (box.height / 100) * canvas.height;

    ctx.fillStyle = backgroundColor;
    ctx.fillRect(x, y, width, height);

    const scale = canvas.width / container.clientWidth;
    const actualFontSize = fontSize * scale;

    ctx.fillStyle = textColor;
    ctx.font = `${actualFontSize}px Arial`;
    ctx.textBaseline = "top";

    const padding = 8 * scale;
    const maxWidth = Math.max(1, width - padding * 2);
    const lines = [];
    let currentLine = "";

    text.split(/\s+/).forEach((word) => {
      const testLine = currentLine ? `${currentLine} ${word}` : word;

      if (currentLine && ctx.measureText(testLine).width > maxWidth) {
        lines.push(currentLine);
        currentLine = word;
      } else {
        currentLine = testLine;
      }
    });

    if (currentLine) lines.push(currentLine);

    const lineHeight = actualFontSize * 1.3;

    lines.forEach((line, index) => {
      ctx.fillText(
        line,
        x + padding,
        y + padding + index * lineHeight,
        maxWidth
      );
    });

    canvas.toBlob((blob) => {
      if (!blob) {
        alert("Could not export the image.");
        return;
      }

      const downloadUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = downloadUrl;
      link.download = "typeinpic-edited-image.png";
      link.click();
      URL.revokeObjectURL(downloadUrl);
    }, "image/png");
  }

  return (
    <div className="app">
      <header className="header">
        <div>
          <h1>TypeInPic Editor</h1>
          <p>Edit text inside your images</p>
        </div>
        <span className="header-tag">OCR Prototype</span>
      </header>

      <main className="main">
        <div className="toolbar">
          <label className="upload-button">
            <input type="file" accept="image/*" onChange={handleUpload} />
            <span>＋ Upload Image</span>
          </label>

          {imageUrl && (
            <>
              <button className="secondary-button" onClick={detectText} disabled={scanning}>
                {scanning ? `Scanning ${progress}%` : "Detect Text"}
              </button>
              <button className="secondary-button" onClick={addTextBox}>
                Add Text Box
              </button>
            </>
          )}
        </div>

        {!imageUrl ? (
          <div className="empty-state">
            <div className="upload-icon">↑</div>
            <h2>Upload an image to get started</h2>
            <p>Choose a PNG, JPG or other supported image.</p>
            <label className="upload-button">
              <input type="file" accept="image/*" onChange={handleUpload} />
              <span>Choose Image</span>
            </label>
          </div>
        ) : (
          <div className="editor-layout">
            <section className="preview-section">
              <div className="section-heading">
                <h2>Image Preview</h2>
                <span>Click a detected word to select it</span>
              </div>

              <div
                className="image-container"
                ref={containerRef}
                onPointerMove={handlePointerMove}
                onPointerUp={stopAction}
                onPointerCancel={stopAction}
              >
                <img
                  ref={imageRef}
                  src={imageUrl}
                  alt="Uploaded image"
                  className="uploaded-image"
                  draggable="false"
                />

                {detectedWords.map((word) => (
                  <button
                    key={word.id}
                    className={`detected-word ${selectedWord === word.id ? "active" : ""}`}
                    style={{
                      left: `${word.left}%`,
                      top: `${word.top}%`,
                      width: `${word.width}%`,
                      height: `${word.height}%`,
                    }}
                    onPointerDown={(event) => event.stopPropagation()}
                    onClick={() => selectWord(word)}
                    title={`Select: ${word.text}`}
                  />
                ))}

                {selected && (
                  <div
                    className="text-box selected"
                    style={{
                      left: `${box.left}%`,
                      top: `${box.top}%`,
                      width: `${box.width}%`,
                      height: `${box.height}%`,
                      backgroundColor,
                      color: textColor,
                      fontSize: `${fontSize}px`,
                    }}
                    onPointerDown={(event) => startAction(event, "move")}
                  >
                    {text}
                    <div
                      className="resize-handle"
                      onPointerDown={(event) => startAction(event, "resize")}
                    />
                  </div>
                )}
              </div>

              <p className="hint">
                Detected words are outlined. Select a word to edit it.
              </p>
            </section>

            <aside className="controls">
              <h2>Text Settings</h2>
              <label htmlFor="edit-text">Edit selected text</label>
              <textarea
                id="edit-text"
                value={text}
                onChange={(event) => setText(event.target.value)}
                rows="4"
              />

              <label htmlFor="font-size">Font size: {fontSize}px</label>
              <input
                id="font-size"
                type="range"
                min="12"
                max="48"
                value={fontSize}
                onChange={(event) => setFontSize(Number(event.target.value))}
              />

              <label htmlFor="text-color">Text colour</label>
              <input
                id="text-color"
                type="color"
                value={textColor}
                onChange={(event) => setTextColor(event.target.value)}
              />

              <label htmlFor="background-color">Replacement box colour</label>
              <input
                id="background-color"
                type="color"
                value={backgroundColor}
                onChange={(event) => setBackgroundColor(event.target.value)}
              />

              <button className="download-button" onClick={downloadImage}>
                Download Edited Image
              </button>

              <p className="small-note">
                OCR detects text regions. The original text is covered with a
                solid colour when exported; complex backgrounds are not restored.
              </p>
            </aside>
          </div>
        )}
      </main>
    </div>
  );
}

export default App;
