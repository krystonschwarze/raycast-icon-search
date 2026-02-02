import { Grid, getPreferenceValues, ActionPanel, Action, Detail, Icon as RaycastIcon, Color } from "@raycast/api";
import { useState, useEffect } from "react";
import { useFigmaIcons } from "./hooks/useFigmaIcons";
import { addDataUrlToIcons, formatIconName, convertToCurrentColor } from "./lib/utils";
import { Preferences, FigmaConfig } from "./types";

export default function Command() {
  const preferences = getPreferenceValues<Preferences>();

  // Config direkt aus Preferences
  const config: FigmaConfig = {
    apiKey: preferences.apiKey,
    fileId: preferences.fileId,
    frameName: preferences.frameName,
  };

  const { icons, loadingState, isInitialLoad, loadIcons, reloadIcons } = useFigmaIcons(config);
  const [searchText, setSearchText] = useState("");

  // Auto-Load beim ersten Start wenn keine Icons im Cache
  useEffect(() => {
    if (!isInitialLoad && icons.length === 0 && loadingState === "idle") {
      loadIcons();
    }
  }, [isInitialLoad, icons.length, loadingState]);

  // Filtere Icons basierend auf Suchtext
  const filteredIcons = icons.filter((icon) => {
    const searchLower = searchText.toLowerCase();
    const nameMatch = icon.name.toLowerCase().includes(searchLower);
    const descriptionMatch = icon.description?.toLowerCase().includes(searchLower) || false;
    return nameMatch || descriptionMatch;
  });

  // Konvertiere zu Data URLs für Grid
  const iconsWithDataUrl = addDataUrlToIcons(filteredIcons);

  // Error State
  if (loadingState === "error") {
    return (
      <Detail
        markdown={`# Icons konnten nicht geladen werden

Bitte überprüfe deine Einstellungen in den Raycast Preferences.

## Mögliche Ursachen

- **API-Key ungültig** - Erstelle einen neuen Token in deinen Figma Settings
- **Datei nicht gefunden** - Überprüfe die File-ID in der Figma-URL
- **Frame nicht gefunden** - Achte auf korrekte Schreibweise des Frame-Namens
- **Keine Berechtigung** - Stelle sicher, dass du Zugriff auf die Datei hast

## Nächste Schritte

1. Öffne die Extension-Einstellungen (⌘ + ,)
2. Überprüfe alle drei Felder
3. Versuche es erneut`}
        actions={
          <ActionPanel>
            <Action
              title="Einstellungen öFfnen"
              icon={RaycastIcon.Gear}
              shortcut={{ modifiers: ["cmd"], key: "," }}
              onAction={() => {
                // Open preferences - Raycast handles this automatically
              }}
            />
            <Action title="Erneut Versuchen" icon={RaycastIcon.ArrowClockwise} onAction={loadIcons} />
          </ActionPanel>
        }
      />
    );
  }

  return (
    <Grid
      columns={8}
      inset={Grid.Inset.Large}
      isLoading={loadingState === "loading"}
      searchBarPlaceholder="Icons durchsuchen..."
      onSearchTextChange={setSearchText}
      throttle
    >
      {iconsWithDataUrl.length === 0 && loadingState !== "loading" && (
        <Grid.EmptyView
          icon={{
            source: searchText ? RaycastIcon.MagnifyingGlass : RaycastIcon.Gear,
            tintColor: searchText ? Color.SecondaryText : Color.Blue,
          }}
          title={searchText ? "Keine Icons gefunden" : "Willkommen bei Icon Search!"}
          description={
            searchText
              ? `Keine Ergebnisse für "${searchText}"`
              : "Konfiguriere zuerst deine Figma-Verbindung in den Einstellungen."
          }
          actions={
            !searchText && (
              <ActionPanel>
                <Action
                  title="Einstellungen öFfnen"
                  icon={RaycastIcon.Gear}
                  shortcut={{ modifiers: ["cmd"], key: "," }}
                  onAction={() => {
                    // Open preferences - Raycast handles this automatically
                  }}
                />
                <Action title="Icons Laden" icon={RaycastIcon.Download} onAction={() => loadIcons()} />
              </ActionPanel>
            )
          }
        />
      )}

      {iconsWithDataUrl.map((icon) => (
        <Grid.Item
          key={icon.id}
          content={{ source: icon.svgDataUrl }}
          title={icon.name}
          subtitle={icon.description}
          actions={
            <ActionPanel>
              <ActionPanel.Section title="Kopieren">
                <Action.CopyToClipboard
                  title="SVG Code Kopieren"
                  content={convertToCurrentColor(icon.svg)}
                  shortcut={{ modifiers: [], key: "return" }}
                />
                <Action.CopyToClipboard
                  title="Als Data URL Kopieren"
                  content={icon.svgDataUrl}
                  shortcut={{ modifiers: ["cmd"], key: "d" }}
                />
                <Action.CopyToClipboard
                  title="Icon-Namen Kopieren"
                  content={icon.name}
                  shortcut={{ modifiers: ["cmd", "shift"], key: "c" }}
                />
              </ActionPanel.Section>

              <ActionPanel.Section title="Ansicht">
                <Action.Push
                  title="Details Anzeigen"
                  icon={RaycastIcon.Info}
                  shortcut={{ modifiers: ["cmd"], key: "i" }}
                  target={<IconDetailView icon={icon} />}
                />
              </ActionPanel.Section>

              <ActionPanel.Section title="Icons">
                <Action
                  title="Icons Neu Laden"
                  icon={RaycastIcon.ArrowClockwise}
                  shortcut={{ modifiers: ["cmd"], key: "r" }}
                  onAction={reloadIcons}
                />
              </ActionPanel.Section>
            </ActionPanel>
          }
        />
      ))}

      {/* Footer Info */}
      {iconsWithDataUrl.length > 0 && (
        <Grid.Section title={`${iconsWithDataUrl.length} ${iconsWithDataUrl.length === 1 ? "Icon" : "Icons"}`}>
          {/* Dummy item for section title */}
        </Grid.Section>
      )}
    </Grid>
  );
}

// Detail View für einzelne Icons
function IconDetailView({
  icon,
}: {
  icon: { name: string; description?: string; width: number; height: number; svg: string; svgDataUrl: string };
}) {
  const svgWithCurrentColor = convertToCurrentColor(icon.svg);

  const markdown = `
# ${formatIconName(icon.name)}

${icon.description || "_Keine Beschreibung_"}

---

## Informationen

- **Name:** \`${icon.name}\`
- **Dimensionen:** ${icon.width} × ${icon.height}px

---

## Vorschau

![${icon.name}](${icon.svgDataUrl})

---

## SVG Code (mit currentColor)

\`\`\`svg
${svgWithCurrentColor}
\`\`\`
  `;

  return (
    <Detail
      markdown={markdown}
      actions={
        <ActionPanel>
          <Action.CopyToClipboard
            title="SVG Code Kopieren"
            content={svgWithCurrentColor}
            shortcut={{ modifiers: [], key: "return" }}
          />
          <Action.CopyToClipboard
            title="Als Data URL Kopieren"
            content={icon.svgDataUrl}
            shortcut={{ modifiers: ["cmd"], key: "d" }}
          />
          <Action.CopyToClipboard
            title="Icon-Namen Kopieren"
            content={icon.name}
            shortcut={{ modifiers: ["cmd", "shift"], key: "c" }}
          />
        </ActionPanel>
      }
    />
  );
}
