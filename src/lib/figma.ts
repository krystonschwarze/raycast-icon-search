/* eslint-disable @typescript-eslint/no-explicit-any */
import { FigmaConfig, Icon, LoadingProgress } from "../types";

// Einfache, funktionierende Figma API Integration
export class FigmaService {
  private apiKey: string;
  private fileId: string;

  constructor(config: FigmaConfig) {
    this.apiKey = config.apiKey;
    this.fileId = config.fileId;
  }

  // Teste API-Verbindung
  async testConnection(): Promise<boolean> {
    try {
      const response = await fetch(`https://api.figma.com/v1/files/${this.fileId}?depth=1`, {
        headers: { "X-Figma-Token": this.apiKey },
      });
      return response.ok;
    } catch (error) {
      console.error("[Figma] Verbindungsfehler:", error);
      return false;
    }
  }

  // Lade Icons aus einem Frame nach Namen (PROGRESSIVE DEPTH SUCHE!)
  async loadIconsFromFrameByName(frameName: string, onProgress?: (progress: LoadingProgress) => void): Promise<Icon[]> {
    try {
      onProgress?.({ current: 10, total: 100, step: "connecting" });

      let targetFrame: unknown = null;

      // PROGRESSIVE DEPTH SUCHE - erhöht depth schrittweise bis Frame gefunden!
      for (let currentDepth = 3; currentDepth <= 10; currentDepth++) {
        try {
          const fileResponse = await fetch(`https://api.figma.com/v1/files/${this.fileId}?depth=${currentDepth}`, {
            headers: { "X-Figma-Token": this.apiKey },
          });

          if (!fileResponse.ok) {
            throw new Error(`Verbindung zu Figma fehlgeschlagen. Bitte überprüfe deinen API-Key und die File-ID.`);
          }

          const fileData = (await fileResponse.json()) as any;

          // Versuche Frame zu finden
          targetFrame = this.findFrameByName(fileData.document, frameName);

          if (targetFrame) {
            break; // Gefunden!
          }
        } catch (err) {
          console.error("[Figma] Fehler beim Laden:", err);
          throw err;
        }
      }

      if (!targetFrame) {
        throw new Error(`Frame "${frameName}" nicht gefunden. Überprüfe den Frame-Namen in Figma.`);
      }

      console.log(`[Figma] Frame "${frameName}" gefunden`);

      // WICHTIG: Lade Frame KOMPLETT über Nodes-API!
      onProgress?.({ current: 20, total: 100, step: "fetching" });

      const frameId = targetFrame.id;
      const nodeResponse = await fetch(`https://api.figma.com/v1/files/${this.fileId}/nodes?ids=${frameId}`, {
        headers: { "X-Figma-Token": this.apiKey },
      });

      if (!nodeResponse.ok) {
        throw new Error(`Frame-Details konnten nicht geladen werden. Überprüfe deine Berechtigungen.`);
      }

      const nodeData = (await nodeResponse.json()) as any;
      const completeFrame = nodeData.nodes[frameId]?.document;

      if (!completeFrame) {
        throw new Error(`Frame-Details konnten nicht geladen werden.`);
      }

      targetFrame = completeFrame;

      // Schritt 2: Extrahiere Icons
      onProgress?.({ current: 30, total: 100, step: "fetching" });

      const iconNodes = this.extractIconNodes(targetFrame);

      if (iconNodes.length === 0) {
        throw new Error(
          `Keine Icons im Frame "${targetFrame.name}" gefunden. Stelle sicher, dass der Frame Components oder Instances enthält.`,
        );
      }

      // Schritt 3: Hole SVG URLs in Batches (50 Icons pro Request)
      onProgress?.({ current: 50, total: 100, step: "fetching" });

      const BATCH_SIZE = 50; // Figma API Limit vermeiden
      const icons: Icon[] = [];
      const allSvgUrls: Record<string, string> = {};

      // Lade SVG URLs in Batches (mit Pause für Rate Limit)
      for (let i = 0; i < iconNodes.length; i += BATCH_SIZE) {
        const batch = iconNodes.slice(i, i + BATCH_SIZE);
        const batchIds = batch.map((node) => node.id);

        // Pause zwischen Batches (außer beim ersten)
        if (i > 0) {
          await new Promise((resolve) => setTimeout(resolve, 1000));
        }

        const svgResponse = await fetch(
          `https://api.figma.com/v1/images/${this.fileId}?ids=${batchIds.join(",")}&format=svg`,
          { headers: { "X-Figma-Token": this.apiKey } },
        );

        if (!svgResponse.ok) {
          if (svgResponse.status === 429) {
            await new Promise((resolve) => setTimeout(resolve, 3000));
            // Retry
            i -= BATCH_SIZE;
            continue;
          }
          throw new Error(`Fehler beim Exportieren der Icons. Bitte versuche es erneut.`);
        }

        const svgData = (await svgResponse.json()) as any;
        Object.assign(allSvgUrls, svgData.images);
      }

      // Schritt 4: Lade Component-Metadaten (für Descriptions)
      onProgress?.({ current: 55, total: 100, step: "fetching" });

      const componentDescriptions: Record<string, string> = {};
      try {
        const componentsResponse = await fetch(`https://api.figma.com/v1/files/${this.fileId}/components`, {
          headers: { "X-Figma-Token": this.apiKey },
        });

        if (componentsResponse.ok) {
          const componentsData = (await componentsResponse.json()) as {
            meta?: { components?: Array<{ node_id: string; description?: string }> };
          };
          if (componentsData.meta?.components) {
            componentsData.meta.components.forEach((comp) => {
              if (comp.description) {
                componentDescriptions[comp.node_id] = comp.description;
              }
            });
          }
        }
      } catch {
        // Silent fail - Descriptions sind optional
      }

      // Schritt 5: Lade SVG-Inhalte
      onProgress?.({ current: 60, total: 100, step: "processing" });

      for (let i = 0; i < iconNodes.length; i++) {
        const node = iconNodes[i];
        const svgUrl = allSvgUrls[node.id];

        if (!svgUrl) {
          continue;
        }

        onProgress?.({
          current: 60 + Math.round((i / iconNodes.length) * 35),
          total: 100,
          currentIcon: node.name,
          step: "processing",
        });

        try {
          const svgContentResponse = await fetch(svgUrl);
          const svgContent = await svgContentResponse.text();

          // Hole Description aus Component-Metadaten oder Node
          let description = node.description;

          // Wenn es ein COMPONENT ist, verwende die ID direkt
          if (node.type === "COMPONENT" && componentDescriptions[node.id]) {
            description = componentDescriptions[node.id];
          }
          // Wenn es eine INSTANCE ist, verwende die componentId
          else if (node.type === "INSTANCE" && node.componentId && componentDescriptions[node.componentId]) {
            description = componentDescriptions[node.componentId];
          }

          icons.push({
            id: node.id,
            name: node.name,
            svg: svgContent,
            width: node.absoluteBoundingBox?.width || 24,
            height: node.absoluteBoundingBox?.height || 24,
            description: description,
          });
        } catch {
          // Silent fail für einzelne Icons
        }
      }

      onProgress?.({ current: 100, total: 100, step: "complete" });

      console.log(`[Figma] ${icons.length} Icons erfolgreich geladen`);
      return icons;
    } catch (error) {
      console.error("[Figma] Fehler:", error);
      throw error;
    }
  }

  // Lade Icons aus einem Frame (by Name oder Node-ID) - DEPRECATED, nur für Fallback
  async loadIconsFromFrame(
    frameName: string,
    nodeId?: string,
    onProgress?: (progress: LoadingProgress) => void,
  ): Promise<Icon[]> {
    try {
      let frameId: string | undefined;
      let targetFrame: any;

      // OPTION 1: Direkte Node-ID verwenden (SCHNELL!)
      if (nodeId) {
        console.log("[Figma] ⚡ Verwende direkte Node-ID:", nodeId);
        onProgress?.({ current: 10, total: 100, step: "connecting" });

        const nodeResponse = await fetch(
          `https://api.figma.com/v1/files/${this.fileId}/nodes?ids=${encodeURIComponent(nodeId)}`,
          { headers: { "X-Figma-Token": this.apiKey } },
        );

        if (!nodeResponse.ok) {
          throw new Error(`Figma API Error: ${nodeResponse.status} - Node-ID möglicherweise ungültig`);
        }

        const nodeData = (await nodeResponse.json()) as any;
        console.log("[Figma] Node-Data geladen");

        targetFrame = nodeData.nodes?.[nodeId]?.document;
        if (!targetFrame) {
          throw new Error(
            `Node mit ID "${nodeId}" nicht gefunden. Überprüfe die Node-ID in der Figma URL (node-id=XXXX-XXXX → verwende XXXX:XXXX).`,
          );
        }

        frameId = nodeId;
        console.log("[Figma] ✓ Frame direkt geladen via Node-ID!");
      }
      // OPTION 2: Nach Frame-Namen suchen (progressive Tiefensuche)
      else {
        onProgress?.({ current: 0, total: 100, step: "connecting" });

        let foundAtDepth: number | null = null;
        let foundNode: any = null;

        // Versuche verschiedene Depths bis Frame gefunden
        for (let currentDepth = 3; currentDepth <= 10; currentDepth++) {
          try {
            console.log(`[Figma] 🔍 Suche mit depth=${currentDepth}...`);

            const fileResponse = await fetch(`https://api.figma.com/v1/files/${this.fileId}?depth=${currentDepth}`, {
              headers: { "X-Figma-Token": this.apiKey },
            });

            if (!fileResponse.ok) {
              throw new Error(`Figma API Error: ${fileResponse.status}`);
            }

            const fileData = (await fileResponse.json()) as any;
            console.log(`[Figma] ✓ Depth ${currentDepth} geladen:`, fileData.name);

            // Versuche Frame zu finden
            foundNode = this.findFrameByName(fileData.document, frameName);

            if (foundNode) {
              console.log(`[Figma] 🎉 Frame "${frameName}" bei depth=${currentDepth} gefunden!`);
              foundAtDepth = currentDepth;
              frameId = foundNode.id;
              targetFrame = foundNode;
              break; // Gefunden!
            } else {
              console.log(`[Figma] ❌ Frame "${frameName}" nicht bei depth=${currentDepth}`);

              // Zeige verfügbare Frames nur beim ersten Versuch
              if (currentDepth === 3) {
                const availableFrames = this.getAllFrames(fileData.document);
                console.log(
                  `[Figma] Verfügbare Frames (erste ${availableFrames.slice(0, 10).length}):`,
                  availableFrames.slice(0, 10),
                );
              }
            }
          } catch (error) {
            console.error(`[Figma] Fehler bei depth=${currentDepth}:`, error);
            throw error;
          }
        }

        if (!foundNode || !frameId) {
          throw new Error(
            `Frame "${frameName}" nicht gefunden (bis depth=10 gesucht).\n\n💡 TIPP: Verwende die Node-ID aus der Figma URL stattdessen!`,
          );
        }

        console.log(`[Figma] ✓ Frame "${frameName}" gefunden bei depth=${foundAtDepth}, ID: ${frameId}`);
      }

      if (!targetFrame) {
        throw new Error("Frame-Daten konnten nicht geladen werden");
      }

      console.log("[Figma] Frame-Details geladen");

      // Step 4: Extrahiere Icon-Nodes
      onProgress?.({ current: 40, total: 100, step: "fetching" });
      const iconNodes = this.extractIconNodes(targetFrame);
      console.log(`[Figma] ${iconNodes.length} Icons gefunden`);

      if (iconNodes.length === 0) {
        throw new Error(`Keine Icons im Frame "${frameName}"`);
      }

      // Step 5: Hole SVG URLs
      onProgress?.({ current: 50, total: 100, step: "fetching" });
      const iconIds = iconNodes.map((n) => n.id);
      console.log(`[Figma] Anfrage SVG URLs für ${iconIds.length} Icons...`);

      const svgResponse = await fetch(
        `https://api.figma.com/v1/images/${this.fileId}?ids=${iconIds.join(",")}&format=svg`,
        { headers: { "X-Figma-Token": this.apiKey } },
      );

      if (!svgResponse.ok) {
        throw new Error(`SVG Export Error: ${svgResponse.status}`);
      }

      const svgData = (await svgResponse.json()) as any;
      console.log("[Figma] SVG URLs erhalten");

      // Step 6: Erstelle Icon-Objekte
      onProgress?.({ current: 60, total: 100, step: "processing" });
      const icons: Icon[] = iconNodes
        .map((node) => ({
          id: node.id,
          name: node.name,
          svg: svgData.images[node.id] || "",
          width: node.absoluteBoundingBox?.width || 24,
          height: node.absoluteBoundingBox?.height || 24,
          description: node.description,
        }))
        .filter((icon) => icon.svg); // Nur Icons mit SVG URL

      // Step 7: Lade SVG-Inhalte
      console.log(`[Figma] Lade ${icons.length} SVG-Dateien...`);
      const iconsWithSvg = await Promise.all(
        icons.map(async (icon, index) => {
          try {
            onProgress?.({
              current: 60 + Math.round((index / icons.length) * 35),
              total: 100,
              currentIcon: icon.name,
              step: "processing",
            });

            const svgResponse = await fetch(icon.svg);
            if (!svgResponse.ok) return null;

            const svgContent = await svgResponse.text();

            if ((index + 1) % 10 === 0) {
              console.log(`[Figma] ${index + 1}/${icons.length} SVGs geladen`);
            }

            return { ...icon, svg: svgContent };
          } catch {
            console.warn(`[Figma] SVG-Fehler für ${icon.name}`);
            return null;
          }
        }),
      );

      const validIcons = iconsWithSvg.filter((icon): icon is Icon => icon !== null);

      onProgress?.({ current: 100, total: 100, step: "complete" });
      console.log(`[Figma] ✓ ${validIcons.length} Icons erfolgreich geladen`);

      return validIcons;
    } catch (error) {
      console.error("[Figma] Fehler:", error);
      throw error;
    }
  }

  // Helper: Finde Frame by Name (akzeptiert ALLE Container-Typen!)
  private findFrameByName(node: any, frameName: string): any {
    if (node.name === frameName) {
      return node;
    }

    if (node.children) {
      for (const child of node.children) {
        const result = this.findFrameByName(child, frameName);
        if (result) return result;
      }
    }

    return null;
  }

  // Helper: Sammle alle Frame-Namen rekursiv
  private getAllFrames(node: any, depth = 0): string[] {
    const frames: string[] = [];

    // Sammle ALLE Nodes die potenziell Icons enthalten könnten
    const interestingTypes = ["FRAME", "SECTION", "GROUP", "COMPONENT_SET", "COMPONENT", "PAGE"];
    if (interestingTypes.includes(node.type)) {
      const indent = "  ".repeat(Math.max(0, depth - 1));
      const typeLabel = node.type !== "FRAME" ? ` [${node.type}]` : "";
      frames.push(`${indent}${node.name}${typeLabel}`);
    }

    // Rekursiv durch ALLE Kinder
    if (node.children && Array.isArray(node.children)) {
      for (const child of node.children) {
        frames.push(...this.getAllFrames(child, depth + 1));
      }
    }

    return frames;
  }

  // Helper: Extrahiere Icon-Nodes (EXAKT wie Web-App - komplett rekursiv!)
  private extractIconNodes(node: any): any[] {
    const icons: any[] = [];

    // Wenn es ein Icon ist (Component oder Instance)
    if (node.type === "COMPONENT" || node.type === "INSTANCE") {
      icons.push(node);
    }

    // Rekursiv durch ALLE Kinder gehen (wie Web-App!)
    if (node.children) {
      for (const child of node.children) {
        icons.push(...this.extractIconNodes(child));
      }
    }

    return icons;
  }
}
