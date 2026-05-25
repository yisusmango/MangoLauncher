# Mango Launcher

![Version](https://img.shields.io/badge/version-1.2.0-blue.svg)
![React](https://img.shields.io/badge/React-20232A?style=flat&logo=react&logoColor=61DAFB)
![Electron](https://img.shields.io/badge/Electron-191970?style=flat&logo=Electron&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-007ACC?style=flat&logo=typescript&logoColor=white)

**Mango Launcher** es un launcher de Minecraft para Windows construido con Electron, React y TypeScript. La meta es simple: abrir Minecraft de forma confiable, administrar instancias sin pelearse con carpetas raras, instalar mods con menos friccion y darle al launcher una capa social propia para jugar con amigos.

La version `1.2.0` convierte a Mango en algo mas que un launcher basico: ahora tiene sistema social, presencia en vivo, solicitudes de amistad, notificaciones con sonido, gestor de mods redisenado, temas visuales, iconos personalizados para instancias y mejoras importantes para Forge moderno.

---

## Caracteristicas Principales

- **📦 Instancias aisladas:** crea perfiles separados de Minecraft, cada uno con su propia carpeta, mods, mundos, configuracion, version y tiempo jugado.
- **🔐 Cuentas Microsoft y modo Offline:** administra varias cuentas, cambia de usuario dentro del launcher y usa perfiles offline cuando haga falta.
- **🤝 Sistema Social Mango:** panel lateral estilo lista de amigos con solicitudes, presencia en vivo, feed social, Minecraft heads, notificaciones toast y sonidos dedicados.
- **🛡️ Identidad social segura:** las cuentas Premium se vinculan con la cuenta de Minecraft seleccionada; las cuentas Offline quedan limitadas a un perfil social por instalacion para reducir duplicados.
- **🧩 Gestor de Mods con Modrinth:** busca, revisa e instala mods compatibles desde una ventana moderna, con deteccion de mods ya instalados y acciones locales para administrar `.jar`.
- **🎒 Modpacks desde Modrinth:** busca modpacks, revisa versiones disponibles e instala packs como nuevas instancias con icono y metadatos.
- **🔧 Soporte para modloaders:** Fabric y Forge estan integrados en el flujo de creacion/arranque. NeoForge y Quilt tienen busqueda/listado de versiones, con instalacion completa marcada como objetivo pendiente.
- **🔥 Forge moderno mas estable:** incluye ajustes para versiones recientes de Forge, reintento automatico cuando Forge termina de preparar el cliente parcheado y mejoras en assets.
- **⚡ Descargas mas claras:** los assets ya no se muestran solo como hashes; el launcher intenta resolver nombres reales de texturas, sonidos y archivos del juego durante la descarga.
- **📸 Galeria de Capturas:** visualiza screenshots de tus instancias, abre carpetas y elimina capturas desde el launcher.
- **🎨 Iconos personalizados de instancia:** elige presets estilo Minecraft o sube tu propia imagen para que cada instancia tenga identidad visual.
- **🌗 Temas visuales:** Oscuro, Claro, Mango y Auto, aplicados tambien a ventanas secundarias como gestor de mods y creacion de instancia.
- **🖥️ Mango Terminal:** consola integrada para ver logs en tiempo real, detectar errores de mods y seguir el arranque de Minecraft.
- **🎮 Discord Rich Presence:** muestra estados dinamicos al navegar por el launcher o jugar una instancia.
- **🔔 SFX y toasts:** sonidos para acciones sociales y notificaciones finas dentro de la interfaz.
- **🚀 Auto-update:** integracion con GitHub Releases para publicar builds y permitir actualizaciones del launcher.

---

## Sistema Social

Mango incluye un cliente social integrado en el launcher. Permite:

- 🧑‍🤝‍🧑 Agregar amigos por username social.
- ✅ Aceptar, denegar o cancelar solicitudes.
- ❌ Eliminar amigos con confirmacion dentro de la UI.
- 🟢 Ver si un amigo esta online, idle o jugando.
- 🕹️ Mostrar la version/modloader cuando un amigo esta en partida.
- 🔔 Recibir toast cuando un amigo se conecta o cuando aceptan tu solicitud.
- 📰 Mantener un feed social limpio con eventos recientes.

El backend social se despliega por separado. Este repositorio contiene el cliente del launcher y se conecta al servicio configurado para Mango Social.

---

## Estado de Modloaders

- 🟩 **Vanilla:** estable.
- 🧵 **Fabric:** estable para creacion y arranque.
- 🔥 **Forge:** integrado, con mejoras especiales para Forge moderno.
- 🧪 **NeoForge:** consulta/listado disponible; instalacion completa pendiente.
- 🧶 **Quilt:** consulta/listado disponible; instalacion completa pendiente.

---

## Roadmap

El launcher ya tiene una base bastante fuerte. Los siguientes objetivos apuntan a pulirlo como producto y hacerlo mas util para grupos de amigos:

- [x] 🖥️ Consola de logs en tiempo real.
- [x] 🎮 Discord Rich Presence.
- [x] 🔐 Soporte de cuentas Microsoft y Offline.
- [x] 📦 Instancias aisladas con playtime.
- [x] ⚡ Descarga optimizada de Minecraft, librerias y assets.
- [x] 🧩 Gestor de mods con Modrinth.
- [x] 🎒 Instalacion de modpacks desde Modrinth.
- [x] 🤝 Sistema social con amigos, solicitudes y presencia en vivo.
- [x] 🔔 Toasts sociales con sonidos.
- [x] 🌗 Temas Oscuro, Claro, Mango y Auto.
- [x] 🎨 Iconos personalizados para instancias.
- [ ] 🌐 Publicar Mango Social en un entorno 24/7 mas solido.
- [ ] 🧪 Completar instalacion real de NeoForge y Quilt.
- [ ] ✉️ Invitar amigos a una instancia o servidor desde el panel social.
- [ ] 🛰️ Detectar servidor/mundo actual y mostrarlo en la presencia social.
- [ ] 👥 Sistema de grupos o salas para comunidades pequenas.
- [ ] 🔁 Sincronizacion de modpacks compartidos para grupos.
- [ ] 🔊 Ajustes de sonido/notificaciones por usuario.
- [ ] 🩺 Mejor diagnostico automatico de crasheos y mods incompatibles.
- [ ] 📤 Exportar/importar instancias completas.

---

## Stack Tecnologico

- **⚙️ Core:** Electron
- **⚛️ Frontend:** React + Vite
- **🧠 Lenguaje:** TypeScript
- **🎨 Estilos:** Tailwind CSS + CSS variables por tema
- **⛏️ Minecraft:** minecraft-launcher-core
- **🔑 Auth Premium:** msmc
- **📡 Social realtime:** socket.io-client
- **🚀 Actualizaciones:** electron-updater + GitHub Releases
- **🎮 Discord:** discord-rpc

---

## Desarrollo

### Requisitos

- Node.js 18 o superior
- Git
- Windows recomendado para probar builds `.exe`

### Instalacion

```bash
git clone https://github.com/yisusmango/MangoLauncher.git
cd MangoLauncher
npm install
```

### Ejecutar en desarrollo

```bash
npm run dev
```

### Typecheck

```bash
npm run typecheck
```

### Build

```bash
npm run build:win
```

Los archivos compilados aparecen en `dist/`.

### Publicar release

```bash
npm run release
```

Ese comando compila y publica usando la configuracion de `electron-builder`.

---

## Notas

- 🌐 El cliente social usa un backend externo de Mango Social. Si el servicio social no esta disponible, el launcher sigue funcionando para instancias, mods y cuentas.
- 🧱 Algunas funciones futuras como grupos, invitaciones y presencia detallada de servidor dependen de ampliar el backend social.
- 🧪 El soporte de NeoForge y Quilt aun no debe considerarse completo hasta terminar su instalacion real.

---

## Contribuciones

Las ideas, issues y pull requests son bienvenidos. Mango Launcher esta creciendo con enfoque en estabilidad, buena experiencia visual y herramientas reales para jugar Minecraft con amigos sin tanto dolor de cabeza.

## Licencia

Este proyecto esta bajo la Licencia MIT. Revisa el archivo `LICENSE` para mas detalles.

---

Hecho con mango 🥭 y mucho codigo.
