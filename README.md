# Figma Icon Search

Raycast Extension zum Durchsuchen und Kopieren von Icons aus Figma.

## Setup

**1. Figma API Token holen**
- Gehe zu [figma.com/settings](https://www.figma.com/settings)
- Erstelle einen neuen Personal Access Token
- Kopiere den Token

**2. File ID & Frame Name**
- Öffne deine Figma-Datei
- Die File-ID findest du in der URL: `figma.com/design/[FILE_ID]/...`
- Merke dir den Namen des Frames mit deinen Icons

**3. Extension konfigurieren**
- Öffne die Extension in Raycast
- Gib API Token, File ID und Frame Name ein
- Fertig!

## Verwendung

- **Enter** → SVG kopieren
- **⌘ + D** → Data URL kopieren  
- **⌘ + I** → Details anzeigen
- **⌘ + R** → Icons neu laden

Icons werden automatisch nach Name und Beschreibung durchsucht.

## Entwicklung

```bash
npm install
npm run dev
```

## Hinweise

- Icons müssen in Figma als Components oder Instances angelegt sein
- SVGs werden automatisch mit `currentColor` konvertiert
- Icons werden gecacht für schnelleren Zugriff