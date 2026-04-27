import { useEffect, useState } from "react";
import { fetchAppConfig } from "../api";

export function useUploadConfig() {
  const [uploadLimitBytes, setUploadLimitBytes] = useState<number | null>(null);
  const [configError, setConfigError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    async function loadConfig() {
      try {
        const config = await fetchAppConfig(controller.signal);
        setUploadLimitBytes(config.max_upload_bytes);
        setConfigError(null);
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
        setConfigError(error instanceof Error ? error.message : "unable to load upload settings.");
      }
    }

    void loadConfig();

    return () => controller.abort();
  }, []);

  return { uploadLimitBytes, configError };
}
