import { useState, useEffect, useCallback } from "react";
import { showToast, Toast, Cache } from "@raycast/api";
import { Icon, FigmaConfig, LoadingState, LoadingProgress } from "../types";
import { FigmaService } from "../lib/figma";

const cache = new Cache();
const CACHE_KEY = "figma-icons";
const CACHE_CONFIG_KEY = "figma-config-hash";

// Erstelle einen Hash aus der Config um zu prüfen ob sich was geändert hat
function configHash(config: FigmaConfig): string {
  return `${config.apiKey}-${config.fileId}-${config.frameName}`;
}

export function useFigmaIcons(config: FigmaConfig) {
  const [icons, setIcons] = useState<Icon[]>([]);
  const [loadingState, setLoadingState] = useState<LoadingState>("idle");
  const [isInitialLoad, setIsInitialLoad] = useState(true);

  // Lade Icons aus Cache beim Start
  useEffect(() => {
    const cachedIcons = cache.get(CACHE_KEY);
    const cachedConfigHash = cache.get(CACHE_CONFIG_KEY);
    const currentConfigHash = configHash(config);

    if (cachedIcons && cachedConfigHash === currentConfigHash) {
      try {
        const parsed = JSON.parse(cachedIcons);
        setIcons(parsed);
        setLoadingState("success");
      } catch (error) {
        console.error("Cache-Fehler:", error);
        cache.remove(CACHE_KEY);
        cache.remove(CACHE_CONFIG_KEY);
      }
    }

    setIsInitialLoad(false);
  }, []);

  // Progress-Handler für Toast-Updates
  const handleProgress = useCallback((progress: LoadingProgress) => {
    const stepMessages = {
      connecting: "Verbinde zu Figma...",
      fetching: "Lade Icon-Daten...",
      processing: "Verarbeite Icons...",
      complete: "Fertig!",
    };

    showToast({
      style: Toast.Style.Animated,
      title: stepMessages[progress.step],
      message: progress.currentIcon ? `${progress.current}% - ${progress.currentIcon}` : `${progress.current}%`,
    });
  }, []);

  // Lade Icons aus Figma
  const loadIcons = useCallback(
    async (forceReload = false) => {
      if (!config.apiKey || !config.fileId || !config.frameName) {
        await showToast({
          style: Toast.Style.Failure,
          title: "Konfiguration unvollständig",
          message: "Bitte konfiguriere API-Key, File-ID und Frame-Name in den Einstellungen",
        });
        return;
      }

      setLoadingState("loading");

      try {
        const figmaService = new FigmaService(config);

        // Teste Verbindung
        const connectionOk = await figmaService.testConnection();

        if (!connectionOk) {
          throw new Error(
            "Figma API-Verbindung fehlgeschlagen. Überprüfe API-Key und File-ID. Möglicherweise existiert die Datei nicht oder du hast keine Zugriffsrechte.",
          );
        }

        // Lade Icons aus Frame nach Namen
        const loadedIcons = await figmaService.loadIconsFromFrameByName(config.frameName, handleProgress);

        // Speichere im Cache
        cache.set(CACHE_KEY, JSON.stringify(loadedIcons));
        cache.set(CACHE_CONFIG_KEY, configHash(config));

        setIcons(loadedIcons);
        setLoadingState("success");

        await showToast({
          style: Toast.Style.Success,
          title: forceReload ? "Icons aktualisiert!" : "Icons geladen!",
          message: `${loadedIcons.length} Icons erfolgreich ${forceReload ? "aktualisiert" : "geladen"}`,
        });
      } catch (error) {
        // Detaillierte Fehleranalyse
        let errorTitle = "Fehler beim Laden";
        let errorMessage = "Unbekannter Fehler";

        if (error instanceof Error) {
          errorMessage = error.message;

          // Spezifische Fehlermeldungen
          if (error.message.includes("Failed to fetch") || error.message.includes("Network")) {
            errorTitle = "Netzwerkfehler";
            errorMessage = "Verbindung zu Figma unterbrochen. Überprüfe deine Internetverbindung.";
          } else if (error.message.includes("401") || error.message.includes("403")) {
            errorTitle = "Authentifizierungsfehler";
            errorMessage = "Ungültiger API-Key oder keine Zugriffsrechte für diese Datei.";
          } else if (error.message.includes("404")) {
            errorTitle = "Datei nicht gefunden";
            errorMessage = "Die Figma-Datei mit dieser ID existiert nicht.";
          } else if (error.message.includes("Frame") && error.message.includes("nicht gefunden")) {
            errorTitle = "Frame nicht gefunden";
            errorMessage = error.message;
          }
        }

        setLoadingState("error");

        await showToast({
          style: Toast.Style.Failure,
          title: errorTitle,
          message: errorMessage,
        });
      }
    },
    [config, handleProgress],
  );

  // Reload-Funktion
  const reloadIcons = useCallback(async () => {
    // Invalidiere Cache
    cache.remove(CACHE_KEY);
    cache.remove(CACHE_CONFIG_KEY);

    // Lade neu
    await loadIcons(true);
  }, [loadIcons]);

  return {
    icons,
    loadingState,
    isInitialLoad,
    loadIcons,
    reloadIcons,
  };
}
