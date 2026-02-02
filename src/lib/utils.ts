import { Icon } from "../types";

// Parse Figma URL und extrahiere File-ID und Node-ID
export function parseFigmaUrl(url: string): { fileId: string; nodeId: string } {
  try {
    // Beispiel URLs:
    // https://www.figma.com/design/fOTq8i3LTPxr6tmYlh0wml/.../...?node-id=14234-35608
    // https://www.figma.com/file/fOTq8i3LTPxr6tmYlh0wml/.../...?node-id=14234-35608

    const urlObj = new URL(url);

    // File-ID aus dem Pfad extrahieren: /design/{fileId}/... oder /file/{fileId}/...
    const pathParts = urlObj.pathname.split("/").filter(Boolean);
    const fileIdIndex = pathParts.findIndex((part) => part === "design" || part === "file");

    if (fileIdIndex === -1 || !pathParts[fileIdIndex + 1]) {
      throw new Error("Ungültige Figma URL - File-ID nicht gefunden");
    }

    const fileId = pathParts[fileIdIndex + 1];

    // Node-ID aus Query-Parameter extrahieren: ?node-id=14234-35608
    const nodeIdParam = urlObj.searchParams.get("node-id");

    if (!nodeIdParam) {
      throw new Error(
        "Ungültige Figma URL - node-id Parameter nicht gefunden. Wähle einen Frame in Figma aus und kopiere dann den Link.",
      );
    }

    // Konvertiere "14234-35608" zu "14234:35608" (Figma API Format)
    const nodeId = nodeIdParam.replace(/-/g, ":");

    return { fileId, nodeId };
  } catch (error) {
    if (error instanceof Error) {
      throw new Error(`Fehler beim Parsen der Figma URL: ${error.message}`);
    }
    throw new Error("Ungültige Figma URL");
  }
}

// Konvertiere alle fill und stroke Attribute zu currentColor
export function convertToCurrentColor(svg: string): string {
  return (
    svg
      // Ersetze fill="#..." oder fill='#...' durch fill="currentColor"
      .replace(/fill=["']#[a-fA-F0-9]{3,8}["']/g, 'fill="currentColor"')
      // Ersetze stroke="#..." oder stroke='#...' durch stroke="currentColor"
      .replace(/stroke=["']#[a-fA-F0-9]{3,8}["']/g, 'stroke="currentColor"')
      // Ersetze fill="rgb(...)" oder fill="rgba(...)" durch fill="currentColor"
      .replace(/fill=["']rgba?\([^)]+\)["']/g, 'fill="currentColor"')
      // Ersetze stroke="rgb(...)" oder stroke="rgba(...)" durch stroke="currentColor"
      .replace(/stroke=["']rgba?\([^)]+\)["']/g, 'stroke="currentColor"')
  );
  // Ersetze fill="none" NICHT - das soll bleiben!
  // Ersetze stroke="none" NICHT - das soll bleiben!
}

// Konvertiere SVG zu Data URL für Raycast Grid.Item
export function svgToDataUrl(svg: string): string {
  // Konvertiere zu currentColor vor dem Encoding
  const svgWithCurrentColor = convertToCurrentColor(svg);
  // btoa ist in Raycast verfügbar (Web API)
  const base64 = btoa(unescape(encodeURIComponent(svgWithCurrentColor)));
  return `data:image/svg+xml;base64,${base64}`;
}

// Icon mit Data URL für Grid anreichern
export interface IconWithDataUrl extends Icon {
  svgDataUrl: string;
}

export function addDataUrlToIcon(icon: Icon): IconWithDataUrl {
  return {
    ...icon,
    svgDataUrl: svgToDataUrl(icon.svg),
  };
}

export function addDataUrlToIcons(icons: Icon[]): IconWithDataUrl[] {
  return icons.map(addDataUrlToIcon);
}

// Formatiere Icon-Namen für Anzeige
export function formatIconName(name: string): string {
  return name.replace(/[-_]/g, " ").replace(/\b\w/g, (l) => l.toUpperCase());
}
