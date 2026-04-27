import { useEffect, useState } from "react";

export function useFilePreviewUrl(file: File | null, fileError: string | null) {
  const [filePreviewUrl, setFilePreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!file || fileError) {
      setFilePreviewUrl(null);
      return;
    }

    const previewUrl = URL.createObjectURL(file);
    setFilePreviewUrl(previewUrl);

    return () => URL.revokeObjectURL(previewUrl);
  }, [file, fileError]);

  return filePreviewUrl;
}
