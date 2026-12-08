/// <reference types="vite/client" />

interface Window {
  adminApi: {
    isDesktop: boolean;
    vaultStatus: () => Promise<boolean>;
    setupVault: (password: string) => Promise<boolean>;
    unlockVault: (password: string) => Promise<boolean>;
    listVaultFiles: () => Promise<Array<{ id: string; name: string; createdAt: string }>>;
    exportVaultFile: (id: string) => Promise<{ canceled: boolean; filePath?: string }>;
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
    chooseFolder: () => Promise<string | FileSystemDirectoryHandle | null>;
    writeFiles: (payload: { folder: string | FileSystemDirectoryHandle | null; files: Array<{ name: string; base64: string }> }) => Promise<string[]>;
    onOpenCustomer: (callback: (customerId: string) => void) => () => void;
  };
}
