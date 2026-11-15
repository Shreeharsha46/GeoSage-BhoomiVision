import { Upload, Image, X, Loader2 } from 'lucide-react';
import { useState } from 'react';

export default function UploadCard({ 
  title, 
  preview, 
  onSelect, 
  onRemove, 
  disabled, 
  loading,
  accept = 'image/*'
}) {
  const [dragActive, setDragActive] = useState(false);

  const handleDrag = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') setDragActive(true);
    else setDragActive(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      onSelect(e.dataTransfer.files[0]);
    }
  };

  const handleFileChange = (e) => {
    if (e.target.files && e.target.files[0]) onSelect(e.target.files[0]);
  };

  if (preview) {
    return (
      <div className="glass-card upload-card">
        <div className="image-preview">
          <img src={preview} alt={title} />
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <strong>{title}</strong>
          <button
            className="btn btn-ghost"
            onClick={onRemove}
            disabled={disabled || loading}
            aria-label={`Remove ${title}`}
          >
            <X size={16} />
          </button>
        </div>
        <input type="file" accept={accept} onChange={handleFileChange} hidden id={`${title}-input`} />
      </div>
    );
  }

  return (
    <div className="glass-card upload-card">
      <label htmlFor={`${title}-input`} className={`upload-area ${dragActive ? 'drag-active' : ''}`} onDragEnter={handleDrag} onDragLeave={handleDrag} onDragOver={handleDrag} onDrop={handleDrop}>
        <input 
          type="file" 
          accept={accept} 
          onChange={handleFileChange} 
          hidden 
          id={`${title}-input`} 
          disabled={disabled || loading}
        />
        <Upload className="upload-icon" size={48} aria-hidden="true" />
        <p className="upload-text">Drag & drop or click to upload</p>
        <p className="upload-hint">Supports PNG, JPG, TIFF up to 10MB</p>
      </label>
      {loading && (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, color: 'var(--text-muted)' }}>
          <Loader2 className="animate-spin" size={20} />
          <span>Processing image...</span>
        </div>
      )}
    </div>
  );
}