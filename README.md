# Mango Launcher 🥭

![Version](https://img.shields.io/badge/version-1.5.0-orange.svg)
![React](https://img.shields.io/badge/React-20232A?style=flat&logo=react&logoColor=61DAFB)
![Electron](https://img.shields.io/badge/Electron-191970?style=flat&logo=Electron&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-007ACC?style=flat&logo=typescript&logoColor=white)
![Web](https://img.shields.io/badge/web-mangolauncher.me-ff8c2b.svg)

**Mango Launcher** es un launcher moderno y técnico de Minecraft para Windows construido con Electron, React y TypeScript. La meta es simple: abrir Minecraft de forma confiable, administrar instancias sin pelearse con carpetas, instalar mods/shaders/packs sin fricción y jugar con amigos (incluso convirtiendo mundos Singleplayer en Multiplayer) desde una capa social integrada.

Sitio oficial: **[mangolauncher.me](https://mangolauncher.me)**

---

## Novedades de la versión `1.5.0`

- **👕 Gestor de Skins 3D integrado:** previsualiza tu skin en 3D con `skinview3d` (rotación 360°, animaciones de caminar/correr/quieto y modelo Steve/Alex), guarda tu biblioteca local de skins favoritas (auto-guardando la actual), importa archivos `.png` o descarga la skin de cualquier username y aplícala a tu cuenta Microsoft en 1 clic sin entrar a `minecraft.net`.
- **✨ Shaders y Resource Packs desde Modrinth:** pestañas dedicadas de **Mods | Shaders | Resource Packs** en cada instancia, con instalación automática de **Iris** (Fabric/Quilt/NeoForge) u **Oculus** (Forge) cuando instalas un shader y aún no tienes motor compatible.
- **📥 Importar `.mrpack` (Modrinth / Prism):** arrastra y suelta un archivo `.mrpack` sobre tus Instancias (o usa el botón **Importar .mrpack**) para crear la instancia automáticamente con su versión, loader, mods y archivos de configuración.
- **👥 Parties / Chat Grupal:** crea grupos de hasta 8 amigos, chatea en tiempo real y usa **Invitar a toda la party** para mandar invitación a todo el grupo (servidor público o mundo LAN P2P) en 1 clic.
- **📦 Compartir Instancias / Modpacks por Chat (1 clic):** envía tu instancia desde el chat 1-a-1 o de party; tus amigos verán una tarjeta con **Instalar instancia (1 clic)** para bajar exactamente la misma versión, loader y mods de Modrinth.
- **📸 Enviar capturas de Galería al Chat:** comparte tus screenshots `F2` directo desde la Galería hacia cualquier amigo o party con vista ampliada al hacer clic.

---

## Características Principales

- **📦 Instancias aisladas:** perfiles separados de Minecraft con su propia carpeta, mods, shaders, resource packs, mundos, configuración, versión y contador de tiempo jugado.
- **🌍 Mango World Share (Singleplayer → Multiplayer gratis):**
  - **Modo P2P directo (WebRTC):** abre tu mundo Singleplayer en LAN, invita a tus amigos desde el panel Social y conéctense PC a PC sin abrir puertos ni instalar mods (funciona incluso en **Vanilla**).
  - **Soporte integrado para `e4mc`:** detección automática de dominios `*.e4mc.link` e instalación en 1 clic para amigos con NAT estricto.
- **🤝 Sistema Social completo:**
  - Lista de amigos, solicitudes, perfiles, bloqueo de usuarios y detección automática del servidor o mundo en el que estás jugando (con toggle de privacidad).
  - **Chat 1-a-1 y Parties grupales** en tiempo real con indicador de *"escribiendo..."*, checks de visto recíprocos estilo WhatsApp (`✓` / `✓✓` configurables por privacidad), envío de capturas e instancias compartidas.
  - Modos de presencia (**Disponible**, **No molestar**, **Invisible**) y nota de estado personalizada.
  - Invitaciones a partida con botón de **lanzar instancia compatible en 1 clic**.
- **👕 Gestor de Skins 3D:** visor interactivo, biblioteca local y subida directa a la API oficial de Mojang.
- **🧩 Contenido con Modrinth:** buscador e instalador de **Mods** (con dependencias recursivas), **Shaders**, **Resource Packs** y **Modpacks**, además de importador local `.mrpack`.
- **🔐 Cuentas Microsoft y modo Offline:** administra múltiples cuentas y cambia de perfil dentro del launcher.
- **📸 Galería de Capturas:** explora, comparte en el chat, abre la carpeta o elimina screenshots de cada instancia.
- **🌗 Temas visuales:** Oscuro, Claro, Mango y Auto en la ventana principal y ventanas secundarias.
- **🖥️ Mango Terminal:** consola integrada para ver logs en tiempo real y detectar errores de mods.
- **🎮 Discord Rich Presence:** estados dinámicos al navegar por el launcher o jugar una instancia.
- **🚀 Auto-update:** actualizaciones automáticas conectadas a GitHub Releases.

---

## Estado de Modloaders

- 🟩 **Vanilla:** estable (con soporte de Resource Packs y Mango World Share P2P).
- 🧵 **Fabric:** estable para creación, arranque, mods, shaders (`Iris`) y `e4mc`.
- 🔥 **Forge:** integrado, con mejoras para Forge moderno, shaders (`Oculus`) y `e4mc`.
- 🧪 **NeoForge:** búsqueda/listado disponible; instalación completa en progreso.
- 🧶 **Quilt:** búsqueda/listado disponible; instalación completa en progreso.

---

## Roadmap

### Completado
- [x] 🖥️ Consola de logs en tiempo real y Discord Rich Presence.
- [x] 🔐 Soporte de cuentas Microsoft y Offline.
- [x] 📦 Instancias aisladas con playtime, iconos personalizados y temas visuales.
- [x] 🧩 Gestor de Mods, Shaders (con auto-Iris/Oculus), Resource Packs y Modpacks con Modrinth.
- [x] 📥 Importador local de archivos `.mrpack` con drag-and-drop.
- [x] 🤝 Sistema Social completo: amigos, chat 1-a-1, vistos recíprocos, typing, DND/Invisible, bloqueos y perfiles.
- [x] 🛰️ Detección automática de servidor/mundo LAN e invitaciones a partida con lanzamiento compatible en 1 clic.
- [x] 🌍 Mango World Share (P2P WebRTC directo + soporte `e4mc` en 1 clic).
- [x] 👥 Parties / Chat Grupal e invitación masiva a toda la party.
- [x] 🔁 Compartir instancias y modpacks por chat con instalación en 1 clic.
- [x] 📸 Galería de capturas con envío directo al chat social.
- [x] 👕 Gestor de Skins 3D integrado con subida oficial a Mojang.

### A futuro
- [ ] 🪟 **Overlay Social in-game:** abrir el panel social sobre Minecraft con un atajo global (`Alt + M` / `Shift + Tab`) y toasts flotantes sin minimizar el juego.
- [ ] 💾 **Backups de mundos Singleplayer (1 clic):** respaldar y restaurar mundos locales antes de jugar con amigos por P2P.
- [ ] ⚡ **Botón "FPS Boost" automático:** instalar en 1 clic los mods de rendimiento recomendados para cada loader y versión (Sodium/Lithium/Embeddium).
- [ ] 🩺 **Analizador inteligente de crasheos:** leer `crash-report` / `latest.log` y explicar en español qué mod o dependencia falló.
- [ ] 🧪 **Instalación completa de NeoForge y Quilt.**
- [ ] 🔊 **Ajustes granulares de sonidos y notificaciones por usuario.**

---

## Stack Tecnológico

- **⚙️ Core:** Electron
- **⚛️ Frontend:** React + Vite + TypeScript
- **🎨 Estilos:** Tailwind CSS + variables CSS por tema
- **👕 Visor 3D:** skinview3d
- **⛏️ Minecraft:** minecraft-launcher-core
- **🔑 Auth Premium:** msmc
- **📡 Social & P2P:** socket.io-client + WebRTC DataChannel
- **🚀 Actualizaciones:** electron-updater + GitHub Releases
- **🎮 Discord:** discord-rpc

---

## Desarrollo

### Requisitos
- Node.js 20 o superior
- Git
- Windows recomendado para compilar builds `.exe`

### Instalación y uso local

```bash
git clone https://github.com/yisusmango/MangoLauncher.git
cd MangoLauncher
npm install
npm run dev
```

### Typecheck y Build

```bash
npm run typecheck
npm run build
npm run build:win
```

Los instaladores compilados aparecen en `dist/`.

---

## Contribuciones y Licencia

Las ideas, issues y pull requests son bienvenidos. Este proyecto está bajo la **Licencia MIT** (revisa `LICENSE` para más detalles).

---

Hecho con mango 🥭 y mucho código.
