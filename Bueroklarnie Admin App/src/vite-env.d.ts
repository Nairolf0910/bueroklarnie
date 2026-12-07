/// <reference types="vite/client" />

interface Window {
  adminApi: {
    saveFile: (payload: { name: string; base64: string }) => Promise<{ canceled: boolean; filePath?: string }>;
    validateEInvoice: (payload: { name: string; base64: string }) => Promise<{
      validationExitCode: number;
      validationXml: string;
      validationStderr: string;
      extractedXml: string | null;
      extractionError: string | null;
      extractionOutput: string;
      extractionExitCode: number | null;
    }>;
    openBackup: () => Promise<{ name: string; base64: string } | null>;
    chooseFolder: () => Promise<string | null>;
    writeFiles: (payload: { folder: string; files: Array<{ name: string; base64: string }> }) => Promise<string[]>;
    onOpenCustomer: (callback: (customerId: string) => void) => () => void;
  };
}
