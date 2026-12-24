import * as DocumentPicker from "expo-document-picker";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { Platform, Share } from "react-native";

const MIME = "application/json";

interface FileKind {
  mimeType: string;
  /** iOS uniform type identifier for the share sheet. */
  uti: string;
}

const JSON_FILE: FileKind = { mimeType: MIME, uti: "public.json" };
export const CSV_FILE: FileKind = {
  mimeType: "text/csv",
  uti: "public.comma-separated-values-text",
};

/** Web downloads the file; iOS and Android open the share sheet. */
export async function saveBackupFile(
  fileName: string,
  text: string,
  kind: FileKind = JSON_FILE,
): Promise<void> {
  if (Platform.OS === "web") {
    const url = URL.createObjectURL(new Blob([text], { type: kind.mimeType }));
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    return;
  }
  const file = new File(Paths.cache, fileName);
  file.create({ overwrite: true });
  file.write(text);
  await Sharing.shareAsync(file.uri, {
    mimeType: kind.mimeType,
    UTI: kind.uti,
    dialogTitle: "Export LogTracker data",
  });
}

/** Returns the chosen file's text, or null when the picker is cancelled. */
export async function pickBackupText(): Promise<string | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: [MIME, "text/plain"],
    copyToCacheDirectory: true,
  });
  if (result.canceled) return null;
  const asset = result.assets[0];
  if (!asset) return null;
  if (asset.file) return asset.file.text();
  return new File(asset.uri).text();
}

/** Web copies to the clipboard, which has no share sheet; phones open the share sheet. */
export async function shareText(text: string): Promise<"shared" | "copied"> {
  if (Platform.OS === "web") {
    await navigator.clipboard.writeText(text);
    return "copied";
  }
  await Share.share({ message: text });
  return "shared";
}
