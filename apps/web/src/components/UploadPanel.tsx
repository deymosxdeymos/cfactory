import { useState } from "react";
import type { ChangeEvent, DragEvent, FormEvent, RefObject } from "react";
import { ALLOWED_IMAGE_TYPES, formatBytes } from "@cfactory/shared";
import { statusMessageId } from "../constants";
import { UploadArrowIcon } from "./UploadArrowIcon";

type UploadPanelProps = {
  file: File | null;
  fileError: string | null;
  filePreviewUrl: string | null;
  inputRef: RefObject<HTMLInputElement>;
  isUploading: boolean;
  canUpload: boolean;
  message: string;
  messageError: string | null;
  messageRef: RefObject<HTMLParagraphElement>;
  onChooseFile: (file: File | undefined) => void;
  onSubmit: () => void;
};

export function UploadPanel({
  file,
  fileError,
  filePreviewUrl,
  inputRef,
  isUploading,
  canUpload,
  message,
  messageError,
  messageRef,
  onChooseFile,
  onSubmit,
}: UploadPanelProps) {
  const [isDragging, setIsDragging] = useState(false);
  function handleFormSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSubmit();
  }

  function handleDropzoneClick() {
    inputRef.current?.click();
  }

  function handleDragOver(event: DragEvent<HTMLButtonElement>) {
    event.preventDefault();
    if (!isUploading && !isDragging) setIsDragging(true);
  }

  function handleDrop(event: DragEvent<HTMLButtonElement>) {
    event.preventDefault();
    setIsDragging(false);
    onChooseFile(event.dataTransfer.files[0]);
  }

  function handleFileInputChange(event: ChangeEvent<HTMLInputElement>) {
    onChooseFile(event.target.files?.[0]);
  }

  return (
    <form className="panel upload-panel flow" aria-label="Upload image" onSubmit={handleFormSubmit}>
      <button
        className="dropzone"
        type="button"
        data-dragging={isDragging ? "true" : "false"}
        data-has-preview={filePreviewUrl ? "true" : "false"}
        aria-label={
          file
            ? `Selected file ${file.name}. Choose a different image.`
            : "Choose an image to upload"
        }
        aria-describedby={statusMessageId}
        aria-invalid={Boolean(fileError)}
        onClick={handleDropzoneClick}
        disabled={isUploading}
        onDragOver={handleDragOver}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
      >
        {filePreviewUrl ? (
          <img className="dropzone__preview" src={filePreviewUrl} alt="" />
        ) : (
          <span className="dropzone__mark" aria-hidden="true">
            <UploadArrowIcon />
            <UploadArrowIcon />
          </span>
        )}
        <span className="dropzone__title">{file ? file.name : "drop image here"}</span>
        {file ? (
          <span className="dropzone__meta">
            {`${file.type || "unknown type"} · ${formatBytes(file.size)}`}
          </span>
        ) : null}
      </button>

      <input
        ref={inputRef}
        className="visually-hidden"
        type="file"
        aria-label="Choose an image to upload"
        accept={ALLOWED_IMAGE_TYPES.join(",")}
        disabled={isUploading}
        tabIndex={-1}
        onChange={handleFileInputChange}
      />

      <button
        className="button"
        type="submit"
        disabled={!canUpload}
        aria-describedby={statusMessageId}
      >
        {isUploading ? "feeding line…" : file ? "start conversion →" : "choose image first"}
      </button>

      <p
        ref={messageRef}
        id={statusMessageId}
        className="message"
        data-state={messageError ? "error" : "info"}
        role={messageError ? "alert" : "status"}
        aria-live={messageError ? "assertive" : "polite"}
      >
        {message}
      </p>
    </form>
  );
}
