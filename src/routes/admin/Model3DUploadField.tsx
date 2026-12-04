import React, { useState, useRef } from 'react';
import { isSupabaseConfigured, uploadGlbModelToSupabase } from '../../lib/supabase';
import { inputCls } from './adminTypes';

interface Model3DUploadFieldProps {
  label?: string;
  value: string;
  onChange: (url: string) => void;
  helperText?: string;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function Model3DUploadField({
  label = '3D Model (.glb) for Interactive Preview',
  value,
  onChange,
  helperText = 'Optional. Upload a .glb 3D footwear asset for interactive 360° & AR viewing.',
}: Model3DUploadFieldProps) {
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [showUrlInput, setShowUrlInput] = useState(false);
  const [fileMeta, setFileMeta] = useState<{ name: string; size: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const processFile = async (file: File) => {
    if (!file || !file.name.toLowerCase().endsWith('.glb')) {
      setUploadError('Please select a valid .glb 3D model file.');
      return;
    }

    setUploadError(null);
    setIsUploading(true);
    const meta = { name: file.name, size: formatFileSize(file.size) };

    try {
      // 1. If Supabase is configured, upload .glb to storage bucket
      if (isSupabaseConfigured) {
        const publicUrl = await uploadGlbModelToSupabase(file, 'models');
        if (publicUrl) {
          setFileMeta(meta);
          onChange(publicUrl);
          setIsUploading(false);
          return;
        }
      }

      // 2. Fallback: local FileReader data URL
      const reader = new FileReader();
      reader.onload = (e) => {
        if (e.target?.result) {
          setFileMeta(meta);
          onChange(e.target.result as string);
        }
        setIsUploading(false);
      };
      reader.onerror = () => {
        setUploadError('Failed to read .glb file locally.');
        setIsUploading(false);
      };
      reader.readAsDataURL(file);
    } catch {
      setUploadError('Error processing .glb upload.');
      setIsUploading(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      processFile(file);
    }
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      processFile(file);
    }
  };

  const handleRemove = () => {
    setFileMeta(null);
    setUploadError(null);
    onChange('');
  };

  return (
    <div className="space-y-1.5 pt-2">
      <div className="flex items-center justify-between">
        <label className="block text-xs font-semibold text-gray-700">
          {label} <span className="text-[11px] font-normal text-gray-400">(Optional)</span>
        </label>
        <button
          type="button"
          onClick={() => setShowUrlInput(!showUrlInput)}
          className="text-[11px] text-primary hover:underline cursor-pointer font-medium"
        >
          {showUrlInput ? 'Hide URL input' : 'Paste .glb URL directly'}
        </button>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept=".glb,model/gltf-binary"
        onChange={handleFileChange}
        className="hidden"
      />

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`relative border-2 border-dashed rounded-xl transition-all duration-200 p-3.5 ${
          isDragging
            ? 'border-primary bg-primary/5'
            : value
              ? 'border-gray-200 bg-gray-50/60'
              : 'border-gray-300 hover:border-gray-400 bg-white'
        }`}
      >
        {value ? (
          <div className="flex items-center gap-3">
            <div className="relative shrink-0 w-14 h-14 rounded-lg border border-gray-200 bg-orange-50 text-primary flex flex-col items-center justify-center shadow-2xs">
              <svg className="w-5 h-5 fill-none stroke-current stroke-1.75" viewBox="0 0 24 24">
                <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
                <polyline points="3.27 6.96 12 12.01 20.73 6.96" />
                <line x1="12" y1="22.08" x2="12" y2="12" />
              </svg>
              <span className="text-[9px] font-bold uppercase tracking-wider mt-0.5">GLB</span>
            </div>

            <div className="flex-1 min-w-0">
              <p className="text-xs font-bold text-gray-800 truncate">
                {fileMeta ? `${fileMeta.name} (${fileMeta.size})` : '3D Model Attached'}
              </p>
              <p className="text-[11px] text-gray-500 truncate mt-0.5">
                {value.startsWith('data:') ? 'Local .glb file ready for 3D viewer' : value}
              </p>

              <div className="flex items-center gap-2 mt-1.5">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isUploading}
                  className="text-[11px] font-semibold text-primary hover:text-[#5E0018] cursor-pointer"
                >
                  Change File
                </button>
                <span className="text-gray-300">•</span>
                <button
                  type="button"
                  onClick={handleRemove}
                  className="text-[11px] font-semibold text-red-500 hover:text-red-700 cursor-pointer"
                >
                  Remove
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div
            onClick={() => fileInputRef.current?.click()}
            className="flex flex-col items-center justify-center py-3 text-center cursor-pointer group"
          >
            <div className="w-9 h-9 rounded-full bg-orange-50 text-primary flex items-center justify-center mb-1.5 group-hover:bg-primary group-hover:text-white transition">
              {isUploading ? (
                <div className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
              ) : (
                <svg className="w-4 h-4 fill-none stroke-current stroke-2" viewBox="0 0 24 24">
                  <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
                  <polyline points="3.27 6.96 12 12.01 20.73 6.96" />
                  <line x1="12" y1="22.08" x2="12" y2="12" />
                </svg>
              )}
            </div>
            <p className="text-xs font-semibold text-gray-700 group-hover:text-primary transition">
              {isUploading ? 'Uploading 3D Model...' : 'Click to upload .glb or drag & drop'}
            </p>
            <p className="text-[11px] text-gray-400 mt-0.5">Binary glTF (.glb) 3D shoe model</p>
          </div>
        )}
      </div>

      {showUrlInput && (
        <input
          type="text"
          value={value}
          onChange={(e) => {
            setFileMeta(null);
            onChange(e.target.value);
          }}
          placeholder="Or paste https://.../model.glb URL or /models/... path"
          className={inputCls + ' text-xs mt-1.5'}
        />
      )}

      {uploadError && <p className="text-xs text-red-500 mt-1">{uploadError}</p>}
      {helperText && !uploadError && <p className="text-[11px] text-gray-400 mt-1">{helperText}</p>}
    </div>
  );
}
