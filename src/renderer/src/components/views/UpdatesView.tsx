import React from 'react'
import { useI18n } from '../../i18n'

interface BilingualText {
  es: string
  en: string
}

interface ChangelogEntry {
  version: string
  date: BilingualText
  title: BilingualText
  type: 'major' | 'minor' | 'patch'
  changes: {
    es: string[]
    en: string[]
  }
}

const updates: ChangelogEntry[] = [
  {
    version: 'v1.7.1',
    date: { es: '9 de Diciembre, 2026', en: 'December 9, 2026' },
    title: {
      es: 'Soporte Bilingüe (ES/EN), Estadísticas, System Tray y Acento Personalizado',
      en: 'Full English/Spanish Support, Playtime Stats, System Tray & Custom Accent'
    },
    type: 'minor',
    changes: {
      es: [
        'Soporte bilingüe completo Español / English en toda la interfaz, ventanas secundarias, panel social, notificaciones, menú de bandeja y notas de versión, con selector de idioma como primer paso del Onboarding y en Ajustes.',
        'Nueva pestaña Estadísticas con horas totales jugadas, racha diaria de juego, gráfica de actividad de los últimos 7 días, instancia favorita y resumen compacto en la barra lateral y perfil social.',
        'System Tray (bandeja del sistema): al activar la opción en Ajustes, cerrar con X mantiene Mango en el icono de la barra de tareas con menú rápido para abrir el launcher o lanzar instancias y servidores con clic derecho.',
        'Color de acento personalizado en Ajustes: elige presets de color o cualquier tono con el selector libre para personalizar botones y brillos sobre cualquiera de los 7 temas.'
      ],
      en: [
        'Full Spanish / English bilingual support across every view, secondary window, social panel, notifications, system tray menu, and release notes, with a Language Picker as the first step of Onboarding and in Settings.',
        'New Statistics tab featuring total playtime, daily play streak, 7-day activity chart, favorite instance, and compact playtime summaries in the sidebar and social profile.',
        'System Tray quick menu: when enabled in Settings, closing with X keeps Mango in your taskbar tray with right-click quick actions to restore the window or launch instances and servers.',
        'Custom Accent Color picker in Settings: choose from preset colors or pick any custom shade to personalize buttons and highlights over any of the 7 themes.'
      ]
    }
  },
  {
    version: 'v1.7.0',
    date: { es: '9 de Diciembre, 2026', en: 'December 9, 2026' },
    title: {
      es: 'Rediseño Visual Completo y Onboarding Interactivo',
      en: 'Complete Visual Redesign & Interactive Onboarding'
    },
    type: 'minor',
    changes: {
      es: [
        'Rediseño integral de todas las secciones y ventanas (Instancias, Servidores, Skins 3D, Galería, Ajustes, Notas de Versión, Consola, Gestor de Mods y Creador de Instancias) con iconografía vectorial y soporte total para los 7 temas.',
        'Nuevo Onboarding interactivo de 5 pasos estilo Discord con botón Saltar: inicia sesión con Microsoft u Offline ahí mismo, mira tu skin 3D y capas oficiales con Elytra en vivo, elige tu tema en tiempo real y ajusta tu RAM.',
        'Tarjetas de Instancias renovadas con botón explícito Jugar, filtros segmentados por loader y header unificado con acceso directo a Nueva Instancia e Importar .mrpack.',
        'Servidores con latencia (ms) codificada por color, Ajustes compactos con mini-vistas previas de cada tema y Consola con búsqueda en vivo y filtros de errores/avisos.',
        'Modal de Cuentas renderizado en Portal centrado sobre toda la pantalla y detección clara cuando la sesión de Microsoft expira al cargar capas oficiales.'
      ],
      en: [
        'Full redesign of every section and window (Instances, Servers, 3D Skins, Gallery, Settings, Release Notes, Console, Mod Manager, and Instance Creator) with vector iconography and full support for all 7 themes.',
        'New interactive Discord-style Onboarding with a Skip button: sign in with Microsoft or Offline right away, preview your 3D skin and official capes with Elytra live, pick your theme in real time, and tune your RAM.',
        'Revamped Instance cards with an explicit Play button, segmented loader filters, and a unified header with quick access to New Instance and Import .mrpack.',
        'Servers with color-coded latency (ms), compact Settings with mini theme previews, and a Console with live search and error/warning filters.',
        'Accounts modal rendered in a centered full-screen Portal and clear detection when a Microsoft session expires while loading official capes.'
      ]
    }
  },
  {
    version: 'v1.6.1',
    date: { es: '3 de Diciembre, 2026', en: 'December 3, 2026' },
    title: {
      es: 'Hotfix Servidores, Carga Instantánea de Skins, Previsualización de Capas y Escalado Responsivo',
      en: 'Servers Hotfix, Instant Skin Loading, Cape Previews & Responsive Scaling'
    },
    type: 'patch',
    changes: {
      es: [
        'Corregido el clic en la pestaña Servidores del menú lateral para abrir Servidores Favoritos (Quick Join) correctamente.',
        'Carga instantánea del Gestor de Skins 3D y su biblioteca local con caché en memoria y descarga en paralelo de capas oficiales.',
        'Nueva miniatura pixel-art de cada capa dentro del selector de capas oficiales.',
        'Escalado fluido responsivo en toda la interfaz y diseño más compacto en Ajustes para reducir el scroll según el tamaño de tu ventana.'
      ],
      en: [
        'Fixed clicking the Servers tab in the sidebar so Favorite Servers (Quick Join) opens reliably.',
        'Instant loading for the 3D Skin Manager and local library with in-memory caching and parallel downloading of official capes.',
        'New pixel-art thumbnail for each cape inside the official capes selector.',
        'Fluid responsive scaling across the entire interface and a more compact Settings layout to reduce scrolling based on window size.'
      ]
    }
  },
  {
    version: 'v1.6.0',
    date: { es: '3 de Diciembre, 2026', en: 'December 3, 2026' },
    title: {
      es: 'Capas 3D + Elytra, Servidores Quick Join, Editor de Instancia y Detector de Crashes',
      en: '3D Capes + Elytra, Quick Join Servers, Instance Editor & Crash Detector'
    },
    type: 'minor',
    changes: {
      es: [
        'Capas oficiales en el Visor 3D de Skins: cambia entre tus capas de Microsoft (o desactívala) y usa el nuevo toggle Capa / Elytra para previsualizar cómo luce tu capa con Elytra.',
        'Servidores Favoritos (Quick Join): nueva pestaña Servidores con ping/jugadores en vivo y botón Entrar directo para abrir Minecraft conectado al servidor en 1 clic.',
        'Botón Unirme en Mango Social: únete directo al servidor público de un amigo con una instancia compatible sin copiar ni pegar IPs.',
        'Editor de Instancia: renombra tus instancias, cambia el icono, asigna RAM exclusiva por instancia y cambia de loader (Vanilla, Fabric, Forge, Quilt, NeoForge) cuando quieras.',
        'Organización de Instancias: fija tus favoritas arriba con estrella, busca por nombre/versión y filtra por loader.',
        'Actualizador de Mods en 1 clic desde Modrinth y Detector inteligente de Crashes en español con botón directo para desactivar el mod culpable.',
        'Galería Pro: copia cualquier captura al portapapeles en 1 clic, filtra por todas las instancias y navega con flechas del teclado.',
        'Tema Mango como tema principal por defecto + 4 nuevos temas visuales (Esmeralda, End, Diamante y Nether), detección de RAM real de tu PC, minimizar al jugar, control de volumen social y Limpiador de Espacio en Disco en 1 clic.'
      ],
      en: [
        'Official Capes in the 3D Skin Viewer: switch between your Microsoft capes (or disable them) and use the new Cape / Elytra toggle to preview how your cape looks on Elytra.',
        'Favorite Servers (Quick Join): new Servers tab with live ping/player counts and a direct Join button to launch Minecraft straight into the server in 1 click.',
        'Join button in Mango Social: jump directly into a friend’s public server using a compatible instance without copying or pasting IPs.',
        'Instance Editor: rename instances, change icons, assign per-instance RAM, and switch loaders (Vanilla, Fabric, Forge, Quilt, NeoForge) anytime.',
        'Instance Organization: pin favorites to the top with a star, search by name/version, and filter by loader.',
        '1-click Mod Updater via Modrinth and a smart Crash Detector with a direct button to disable the offending mod.',
        'Pro Gallery: copy any screenshot to the clipboard in 1 click, filter across all instances, and navigate with arrow keys.',
        'Mango theme as the default signature theme + 4 new visual themes (Emerald, End, Diamond, and Nether), real PC RAM detection, minimize on launch, social sound volume control, and 1-click Disk Space Cleaner.'
      ]
    }
  },
  {
    version: 'v1.5.1',
    date: { es: '3 de Diciembre, 2026', en: 'December 3, 2026' },
    title: {
      es: 'Parche de Seguridad y Protección del Cliente',
      en: 'Security Patch & Client Protection'
    },
    type: 'patch',
    changes: {
      es: [
        'Blindaje del importador de modpacks (.mrpack) y extracción de archivos para prevenir inyección de comandos mediante nombres de archivo manipulados.',
        'Restricción estricta del protocolo interno mango-file y de enlaces externos (solo http/https) para proteger tus archivos locales.',
        'Protección anti-path-traversal al activar o eliminar mods y límite de sockets simultáneos en túneles P2P locales.'
      ],
      en: [
        'Hardened the .mrpack modpack importer and archive extraction to prevent command injection via crafted filenames.',
        'Strict restrictions on the internal mango-file protocol and external links (http/https only) to protect local files.',
        'Anti-path-traversal protection when toggling or deleting mods and concurrent socket limits for local P2P tunnels.'
      ]
    }
  },
  {
    version: 'v1.5.0',
    date: { es: '2 de Diciembre, 2026', en: 'December 2, 2026' },
    title: {
      es: 'Skins 3D, Shaders, Resource Packs, .mrpack y Parties',
      en: '3D Skins, Shaders, Resource Packs, .mrpack & Parties'
    },
    type: 'minor',
    changes: {
      es: [
        'Gestor de Skins 3D integrado: previsualiza tu skin en 3D con animaciones (Quieto, Caminar, Correr), guarda tus skins favoritas en tu biblioteca local, importa por PNG o username de Minecraft y aplícala en 1 clic a tu cuenta Microsoft.',
        'Instalador de Shaders y Resource Packs desde Modrinth dentro del gestor de cada instancia, con instalación automática de Iris u Oculus si tu instancia aún no tiene motor de shaders.',
        'Importador local de modpacks .mrpack (Modrinth / Prism): arrastra y suelta un archivo .mrpack en Instancias o usa el botón Importar .mrpack para crear la instancia automáticamente.',
        'Parties / Chat Grupal: crea grupos de hasta 8 amigos, chatea en tiempo real y usa el botón "Invitar a toda la party" para llevar a todo tu grupo a tu servidor o mundo LAN P2P en 1 clic.',
        'Compartir Instancias / Modpacks por Chat (1 clic): manda tus instancias con sus mods de Modrinth a un amigo o party para que la instalen en 1 clic.',
        'Compartir capturas de la Galería directo en el chat social (1-a-1 o en party) con vista ampliada al hacer clic.'
      ],
      en: [
        'Built-in 3D Skin Manager: preview your skin in 3D with animations (Idle, Walk, Run), save favorites to your local library, import via PNG or Minecraft username, and apply to your Microsoft account in 1 click.',
        'Shaders & Resource Packs installer from Modrinth inside each instance manager, with automatic Iris or Oculus installation if your instance lacks a shader engine.',
        'Local .mrpack modpack importer (Modrinth / Prism): drag and drop a .mrpack file into Instances or click Import .mrpack to create the instance automatically.',
        'Parties / Group Chat: create groups of up to 8 friends, chat in real time, and use "Invite entire party" to bring your whole group into your server or P2P LAN world in 1 click.',
        '1-click Instance / Modpack sharing in chat: send your instances and their Modrinth mods to a friend or party so they can install them in 1 click.',
        'Share Gallery screenshots directly into social chat (1-on-1 or party) with click-to-zoom preview.'
      ]
    }
  },
  {
    version: 'v1.4.3',
    date: { es: '1 de Diciembre, 2026', en: 'December 1, 2026' },
    title: {
      es: 'Fix WebRTC P2P en Windows (mDNS) y Diagnóstico',
      en: 'Windows WebRTC P2P Fix (mDNS) & Diagnostics'
    },
    type: 'patch',
    changes: {
      es: [
        'Desactivado el ocultamiento mDNS (.local) en Electron para que los candidatos ICE locales IPv4 conecten al instante en Windows y redes locales.',
        'Mensajes de diagnóstico claros si el túnel P2P falla (indicando si faltó respuesta del anfitrión o si el NAT/firewall bloqueó ICE).'
      ],
      en: [
        'Disabled mDNS (.local) obfuscation in Electron so local IPv4 ICE candidates connect instantly on Windows and LAN networks.',
        'Clear diagnostic messages if a P2P tunnel fails (indicating whether the host did not respond or NAT/firewall blocked ICE).'
      ]
    }
  },
  {
    version: 'v1.4.2',
    date: { es: '1 de Diciembre, 2026', en: 'December 1, 2026' },
    title: {
      es: 'Hotfix Conexión P2P WebRTC',
      en: 'WebRTC P2P Connection Hotfix'
    },
    type: 'patch',
    changes: {
      es: [
        'Corregida condición de carrera en la señalización WebRTC donde los candidatos ICE locales podían llegar antes del offer y dejar el túnel atascado en "Conectando...".',
        'La IP local del túnel (127.0.0.1:puerto) ahora se muestra únicamente cuando el túnel P2P está conectado y listo, junto con un timeout de 15s si existe NAT estricto.'
      ],
      en: [
        'Fixed a race condition in WebRTC signaling where local ICE candidates could arrive before the offer and leave the tunnel stuck on "Connecting...".',
        'The local tunnel IP (127.0.0.1:port) is now shown only once the P2P tunnel is connected and ready, along with a 15s timeout for strict NAT.'
      ]
    }
  },
  {
    version: 'v1.4.1',
    date: { es: '1 de Diciembre, 2026', en: 'December 1, 2026' },
    title: {
      es: 'Hotfix Detección de Mundos LAN',
      en: 'LAN World Detection Hotfix'
    },
    type: 'patch',
    changes: {
      es: [
        'Corregida la detección automática de mundos abiertos en LAN en Minecraft 1.19 a 1.21.8+ (ahora detecta "Started serving on <puerto>" independientemente del idioma).',
        'Se agregó un campo de respaldo manual en el panel Social por si algún mod cambia el mensaje de LAN en los logs.'
      ],
      en: [
        'Fixed automatic detection of LAN worlds in Minecraft 1.19 through 1.21.8+ (now detects "Started serving on <port>" regardless of game language).',
        'Added a manual fallback port field in the Social panel in case a mod alters the LAN log message.'
      ]
    }
  },
  {
    version: 'v1.4.0',
    date: { es: '1 de Diciembre, 2026', en: 'December 1, 2026' },
    title: {
      es: 'Mango World Share (Mundos Singleplayer a Multiplayer)',
      en: 'Mango World Share (Singleplayer to Multiplayer Worlds)'
    },
    type: 'minor',
    changes: {
      es: [
        'Comparte tus mundos Singleplayer por P2P directo (WebRTC): abre tu mundo en LAN, invita a tus amigos desde el panel Social y conéctense directamente PC a PC sin abrir puertos ni instalar mods (funciona incluso en Vanilla).',
        'Soporte nativo para e4mc: detección automática de dominios *.e4mc.link al abrir en LAN y botón de 1 clic para instalar e4mc en instancias con loader (Fabric, Forge, NeoForge, Quilt) cuando algún amigo tiene NAT estricto.',
        'Tarjeta de túnel P2P activo para el invitado con IP local lista (127.0.0.1:puerto), botón Copiar IP y botón para lanzar una instancia compatible en 1 clic.'
      ],
      en: [
        'Share Singleplayer worlds via direct P2P (WebRTC): open your world to LAN, invite friends from the Social panel, and connect PC-to-PC with no port forwarding or mods required (even works on Vanilla).',
        'Native e4mc support: automatic *.e4mc.link domain detection on LAN open and a 1-click button to install e4mc on modded instances (Fabric, Forge, NeoForge, Quilt) when a friend has strict NAT.',
        'Active P2P tunnel card for guests with ready-to-use local IP (127.0.0.1:port), Copy IP button, and 1-click compatible instance launch.'
      ]
    }
  },
  {
    version: 'v1.3.0',
    date: { es: '1 de Diciembre, 2026', en: 'December 1, 2026' },
    title: {
      es: 'Chat Directo, Servidores en Vivo e Invitaciones',
      en: 'Direct Chat, Live Servers & Game Invites'
    },
    type: 'minor',
    changes: {
      es: [
        'Chat directo 1 a 1 integrado en el panel de Amigos con indicador de escribiendo, historial y checks de Visto (✓ / ✓✓) con privacidad recíproca estilo WhatsApp configurable en Ajustes.',
        'Detección automática del servidor multijugador de Minecraft en el que estás jugando (con toggle de privacidad en Ajustes), botón Copiar IP y botón para lanzar una instancia compatible en 1 clic.',
        'Sistema de invitaciones de servidor en tiempo real para invitar amigos conectados a tu partida.',
        'Nuevos modos de presencia: Disponible, No molestar (silencia toasts y sonidos) e Invisible, además de nota de estado personalizada.',
        'Badge de notificaciones en la barra lateral sobre el botón de Amigos para ver mensajes sin leer, solicitudes e invitaciones pendientes.',
        'Tarjeta de perfil rápido al tocar a un amigo (skin de cuerpo completo, tipo Premium/Offline, fecha de amistad) y sistema completo de bloqueo/desbloqueo de usuarios.'
      ],
      en: [
        'Built-in 1-on-1 direct chat in the Friends panel with typing indicators, message history, and Seen checkmarks (✓ / ✓✓) with reciprocal privacy configurable in Settings.',
        'Automatic detection of the Minecraft multiplayer server you are playing on (with a privacy toggle in Settings), Copy IP button, and 1-click compatible instance launch.',
        'Real-time server invite system to invite online friends to your session.',
        'New presence modes: Online, Do Not Disturb (mutes toasts and sounds), and Invisible, plus custom status notes.',
        'Notification badge on the sidebar Friends button showing unread messages, friend requests, and pending invites.',
        'Quick profile modal when clicking a friend (full-body skin, Premium/Offline badge, friends-since date) and full user block/unblock management.'
      ]
    }
  },
  {
    version: 'v1.2.4',
    date: { es: '1 de Diciembre, 2026', en: 'December 1, 2026' },
    title: {
      es: 'Presencia Social en Tiempo Real y Estabilidad',
      en: 'Real-Time Social Presence & Stability'
    },
    type: 'patch',
    changes: {
      es: [
        'Presencia en tiempo real más precisa: los amigos pasan a Desconectado al instante al cerrar el launcher y la última vez visto ahora respeta correctamente la zona horaria local (UTC).',
        'El estado Jugando ahora se activa cuando Minecraft arranca realmente y soporta múltiples instancias abiertas al mismo tiempo.',
        'Eliminar un amigo ahora actualiza la lista en tiempo real en ambos lados sin esperar al refresco periódico.',
        'Conexión social más ligera y estable: se eliminó el tráfico duplicado entre Socket.IO y heartbeat HTTP, evitando reconexiones innecesarias.',
        'Mayor seguridad en perfiles offline: las cuentas nuevas ahora requieren una contraseña mínima de 8 caracteres.'
      ],
      en: [
        'More accurate real-time presence: friends switch to Offline immediately when closing the launcher, and last-seen timestamps now properly respect local timezone (UTC).',
        'Playing status now activates only once Minecraft actually starts and supports multiple instances running simultaneously.',
        'Removing a friend now updates both lists in real time without waiting for a periodic refresh.',
        'Lighter, more stable social connection: eliminated duplicate traffic between Socket.IO and HTTP heartbeats, avoiding unnecessary reconnects.',
        'Stronger offline profile security: new accounts now require a minimum 8-character password.'
      ]
    }
  },
  {
    version: 'v1.2.3',
    date: { es: '3 de Junio, 2026', en: 'June 3, 2026' },
    title: {
      es: 'Heartbeat Social Estable',
      en: 'Stable Social Heartbeat'
    },
    type: 'patch',
    changes: {
      es: [
        'El contador de usuarios online ahora usa un heartbeat autenticado para marcar presencia incluso si el socket tarda en conectarse.',
        'Mejor estabilidad del indicador online al abrir el launcher instalado, sin depender de abrir otro cliente o el modo desarrollo.',
        'El backend social ahora combina sockets activos y heartbeats recientes para calcular usuarios conectados de forma más confiable.'
      ],
      en: [
        'The online user counter now uses an authenticated heartbeat to report presence even if the socket takes a moment to connect.',
        'Improved stability of the online indicator when opening the installed launcher without relying on another client or dev mode.',
        'The social backend now combines active sockets and recent heartbeats for a more reliable online count.'
      ]
    }
  },
  {
    version: 'v1.2.2',
    date: { es: '3 de Junio, 2026', en: 'June 3, 2026' },
    title: {
      es: 'Hotfix del Contador Online',
      en: 'Online Counter Hotfix'
    },
    type: 'patch',
    changes: {
      es: [
        'Corrección del indicador de usuarios online para que actualice correctamente al abrir el launcher sin depender de abrir el panel social.',
        'La conexión social ahora reenvía la presencia y refresca estadísticas al conectarse o reconectarse.',
        'Mejor compatibilidad de la conexión social en producción usando WebSocket con fallback, evitando que Cloudflare o una reconexión lenta dejen el contador en cero.'
      ],
      en: [
        'Fixed the online user indicator so it updates right on launcher startup without needing to open the social panel.',
        'Social connection now re-emits presence and refreshes stats upon connecting or reconnecting.',
        'Better production social compatibility using WebSocket with fallback, preventing Cloudflare or slow reconnects from leaving the counter at zero.'
      ]
    }
  },
  {
    version: 'v1.2.1',
    date: { es: '3 de Junio, 2026', en: 'June 3, 2026' },
    title: {
      es: 'Seguridad Social e Indicador Online',
      en: 'Social Security & Online Indicator'
    },
    type: 'patch',
    changes: {
      es: [
        'Nuevo indicador de usuarios online en la vista de Instancias, con pulso verde para mostrar actividad global del launcher.',
        'Almacenamiento local más seguro: los datos sensibles de autenticación y sesión social ahora se guardan cifrados cuando el sistema lo permite.',
        'Sistema social más blindado: validaciones más estrictas, límites contra abuso y conexiones preparadas para un backend con reglas de seguridad más sólidas.',
        'Mejoras internas para reducir riesgos al manejar tokens, sesiones Premium y perfiles sociales dentro del launcher.'
      ],
      en: [
        'New online users indicator in the Instances view with a green pulse showing live global launcher activity.',
        'Safer local storage: sensitive auth and social session data is now stored encrypted whenever the OS supports it.',
        'Hardened social system: stricter validation, anti-abuse rate limits, and connections ready for stronger backend security rules.',
        'Internal improvements to reduce risks when handling tokens, Premium sessions, and social profiles.'
      ]
    }
  },
  {
    version: 'v1.2.0',
    date: { es: '25 de Mayo, 2026', en: 'May 25, 2026' },
    title: {
      es: 'Sistema Social, Temas y Experiencia Pulida',
      en: 'Social System, Themes & Polished Experience'
    },
    type: 'major',
    changes: {
      es: [
        'Nuevo sistema social integrado: panel lateral de amigos, solicitudes, presencia en vivo, feed social y notificaciones elegantes dentro del launcher.',
        'Perfiles sociales más seguros: las cuentas Premium se vinculan con la cuenta de Minecraft y las cuentas Offline quedan limitadas por instalación para evitar perfiles duplicados.',
        'Rediseño visual completo en Ajustes, Gestor de Mods, Creación de Instancias y Galería, con mejor soporte para los temas Oscuro, Claro y Mango.',
        'Nuevo selector de iconos para instancias: presets estilo Minecraft, subida de imagen propia y vista previa directa en las tarjetas.',
        'Mejoras de estabilidad en Forge moderno, descarga de assets con nombres legibles y sistema de sonidos/notificaciones más confiable.'
      ],
      en: [
        'New built-in social system: friends side panel, friend requests, live presence, social feed, and sleek in-launcher notifications.',
        'Safer social profiles: Premium accounts link directly to your Minecraft account and Offline accounts are limited per installation to prevent duplicates.',
        'Full visual refresh across Settings, Mod Manager, Instance Creator, and Gallery with improved Dark, Light, and Mango theme support.',
        'New instance icon picker: Minecraft-style presets, custom image upload, and live preview on instance cards.',
        'Stability improvements for modern Forge, readable asset downloads, and a more reliable sounds/notifications system.'
      ]
    }
  },
  {
    version: 'v1.1.2',
    date: { es: '30 de Abril, 2026', en: 'April 30, 2026' },
    title: {
      es: 'Descargas Ultrarrápidas y Nuevo Gestor de Mods',
      en: 'Ultra-Fast Downloads & New Mod Manager'
    },
    type: 'minor',
    changes: {
      es: [
        'Corrección definitiva en el motor de Modrinth: el instalador ahora procesa correctamente los formatos de versión, garantizando la descarga de todos los mods (.jar) y sus dependencias sin falsos positivos.',
        'Optimización extrema en la descarga de instancias: reestructuración del gestor de red para que los assets y versiones de Minecraft se descarguen a máxima velocidad sin cuellos de botella.',
        'Rediseño total del Gestor de Mods: nueva interfaz de usuario (UI) más limpia, moderna e intuitiva para administrar tu colección de forma más fluida.'
      ],
      en: [
        'Definitive fix in the Modrinth engine: the installer now properly parses version formats, ensuring all mods (.jar) and dependencies download without false positives.',
        'Major download speed optimization for instances: restructured network manager so Minecraft assets and versions download at full speed without bottlenecks.',
        'Complete Mod Manager redesign: cleaner, modern, and more intuitive UI to manage your mod collection smoothly.'
      ]
    }
  },
  {
    version: 'v1.1.1',
    date: { es: '29 de Abril, 2026', en: 'April 29, 2026' },
    title: {
      es: 'Actualización de Mods: Modrinth y Estado de Ventana',
      en: 'Mods Update: Modrinth & Window State'
    },
    type: 'major',
    changes: {
      es: [
        'Integración total con la API de Modrinth: busca e instala miles de mods directamente desde el launcher.',
        'Motor de dependencias inteligente: el instalador ahora detecta y descarga automáticamente los mods requeridos (ej. Sodium al instalar Iris).',
        'Sistema de notificaciones "Mango Toast": avisos elegantes y animados con auto-cierre de 3 segundos que detallan los archivos instalados.',
        'Persistencia de Ventana: el launcher ahora recuerda su tamaño y resolución; se abrirá exactamente como lo cerraste.',
        'Seguridad de Instancias: bloqueo automático del gestor de mods en versiones Vanilla para evitar errores de compatibilidad.',
        'Acceso rápido a archivos: nuevo botón "Abrir Carpeta de Mods" dentro del gestor para ir directo al directorio de mods de la instancia.',
        'Gestión local avanzada: permite activar, desactivar o eliminar permanentemente archivos .jar desde la interfaz.'
      ],
      en: [
        'Full Modrinth API integration: browse and install thousands of mods directly from the launcher.',
        'Smart dependency engine: automatically detects and downloads required mods (e.g. Sodium when installing Iris).',
        '"Mango Toast" notification system: sleek animated toasts with 3-second auto-dismiss listing installed files.',
        'Window persistence: the launcher now remembers its window size and resolution between sessions.',
        'Instance safety: automatically disables mod management on Vanilla instances to prevent compatibility issues.',
        'Quick file access: new "Open Mods Folder" button inside the manager to jump straight to the instance mods directory.',
        'Advanced local management: enable, disable, or permanently delete .jar files right from the UI.'
      ]
    }
  },
  {
    version: 'v1.0.10',
    date: { es: '29 de Abril, 2026', en: 'April 29, 2026' },
    title: {
      es: 'Refactor de Ajustes y Corrección de Rutas',
      en: 'Settings Refactor & Path Fixes'
    },
    type: 'patch',
    changes: {
      es: [
        'Corrección crítica en el ruteo del directorio de datos: el botón de "Abrir Carpeta" ahora dirige exactamente a la raíz en Roaming de forma dinámica.',
        'Rediseño completo de la vista de Ajustes, eliminando información redundante para una interfaz más limpia y profesional.',
        'Reimplementación de los selectores deslizantes (sliders) dinámicos para la asignación de memoria RAM.',
        'Ajuste en la comunicación IPC y tipado estricto (TypeScript) para garantizar la ejecución segura de operaciones del sistema.'
      ],
      en: [
        'Critical fix for data directory routing: the "Open Folder" button now points dynamically to the exact Roaming root.',
        'Full Settings view redesign removing redundant info for a cleaner, more professional interface.',
        'Reimplemented dynamic sliders for Java RAM allocation.',
        'Refined IPC communication and strict TypeScript typing to ensure safe system operations.'
      ]
    }
  },
  {
    version: 'v1.0.9',
    date: { es: '29 de Abril, 2026', en: 'April 29, 2026' },
    title: {
      es: 'Mantenimiento Técnico y Ventanas Nativas',
      en: 'Technical Maintenance & Native Windows'
    },
    type: 'minor',
    changes: {
      es: [
        'Implementación de Log Cleaner individual: ahora puedes borrar archivos .log.gz de cada instancia para liberar espacio.',
        'Sistema de Playtime funcional: registro y acumulación precisa del tiempo de juego por sesión en cada instancia.',
        'Nuevo motor de creación en ventana nativa: interfaz panorámica independiente de 1100px para una mejor gestión visual.',
        'Asignación inteligente de nombres: el sistema sugiere automáticamente el nombre de la versión si el campo se deja vacío.',
        'Soporte avanzado para Fabric: integración directa con metadatos oficiales para mostrar versiones y fechas exactas.',
        'Refactorización estética: nueva visualización de sugerencias (ghost text) con opacidad reducida en campos de configuración.',
        'Arquitectura multiproceso: implementación de ruteo por Hash para gestionar ventanas secundarias de forma eficiente.'
      ],
      en: [
        'Per-instance Log Cleaner: delete .log.gz files per instance to free up disk space.',
        'Working Playtime system: accurate session playtime tracking and accumulation per instance.',
        'New native window creation engine: dedicated 1100px wide interface for better visual workflow.',
        'Smart naming: automatically suggests the version name if the name field is left blank.',
        'Advanced Fabric support: direct integration with official metadata to show exact versions and dates.',
        'Visual polish: subtle ghost-text placeholders in configuration fields.',
        'Multi-window architecture: hash-based routing to efficiently manage secondary windows.'
      ]
    }
  },
  {
    version: 'v1.0.8',
    date: { es: '28 de Abril, 2026', en: 'April 28, 2026' },
    title: {
      es: 'Galería de Capturas y Motor de Imágenes',
      en: 'Screenshot Gallery & Image Engine'
    },
    type: 'minor',
    changes: {
      es: [
        'Implementación del Screenshots Manager: visualiza tus capturas de Minecraft directamente desde el launcher.',
        'Nuevo protocolo nativo "mango-file": carga optimizada de imágenes locales sin restricciones de seguridad de Chromium.',
        'Sistema de reparación de rutas en Windows para asegurar la carga correcta de archivos desde AppData.',
        'Gestión de archivos: botones dedicados para borrar capturas y abrir la carpeta de screenshots en el explorador.',
        'Mejora en Discord RPC: estado dinámico "Viendo sus Capturas" al navegar por la galería.'
      ],
      en: [
        'Screenshots Manager: browse your Minecraft screenshots directly inside the launcher.',
        'New native "mango-file" protocol: optimized local image loading without Chromium security restrictions.',
        'Windows path normalization to reliably load files from AppData.',
        'File management: dedicated buttons to delete screenshots and open the screenshots folder in Explorer.',
        'Discord RPC improvement: dynamic "Viewing Screenshots" status when browsing the gallery.'
      ]
    }
  },
  {
    version: 'v1.0.7',
    date: { es: '28 de Abril, 2026', en: 'April 28, 2026' },
    title: {
      es: 'Discord Rich Presence: Conectando a los Panas',
      en: 'Discord Rich Presence'
    },
    type: 'minor',
    changes: {
      es: [
        'Integración nativa con Discord Rich Presence (RPC) para mostrar tu estado en tiempo real.',
        'Estados dinámicos al navegar: Discord ahora muestra si estás configurando el motor, explorando mods o gestionando instancias.',
        'Telemetría de juego en vivo: Al abrir Minecraft, tu perfil mostrará el nombre de la instancia, la versión exacta y el modloader (Vanilla/Fabric).',
        'Integración del icono oficial de Mango Launcher en el perfil de usuario de Discord.'
      ],
      en: [
        'Native Discord Rich Presence (RPC) integration to display your live status.',
        'Dynamic browsing states: Discord shows when you are tweaking settings, browsing mods, or managing instances.',
        'Live gameplay telemetry: while playing Minecraft, your profile displays the instance name, exact version, and modloader (Vanilla/Fabric).',
        'Official Mango Launcher icon integrated into your Discord activity profile.'
      ]
    }
  },
  {
    version: 'v1.0.6',
    date: { es: '28 de Abril, 2026', en: 'April 28, 2026' },
    title: {
      es: 'Telemetría y Control Total',
      en: 'Telemetry & Full Control'
    },
    type: 'major',
    changes: {
      es: [
        'Implementación de Mango Terminal: Consola de logs en tiempo real para monitorear el arranque de Minecraft y detectar errores de mods.',
        'Nuevo sistema de notificaciones "Mango Toast" para actualizaciones de la aplicación, eliminando ventanas nativas del sistema.',
        'Panel lateral expandido con acceso directo a la consola técnica (>_).',
        'Optimización del consumo de memoria al limitar el historial de logs en el frontend.',
        'Mejoras en el auto-scroll de la terminal y resaltado de errores en color rojo.'
      ],
      en: [
        'Mango Terminal: real-time log console to monitor Minecraft startup and spot mod errors.',
        'New "Mango Toast" notification system for app updates, replacing native OS dialogs.',
        'Expanded sidebar with quick access to the technical console (>_).',
        'Memory usage optimization by capping frontend log history.',
        'Improved terminal auto-scroll and red error highlighting.'
      ]
    }
  },
  {
    version: 'v1.0.5',
    date: { es: '28 de Abril, 2026', en: 'April 28, 2026' },
    title: {
      es: 'Interfaz',
      en: 'Interface'
    },
    type: 'patch',
    changes: {
      es: ['Nuevo diálogo para el autoupdater.'],
      en: ['New dialog for the auto-updater.']
    }
  },
  {
    version: 'v1.0.4',
    date: { es: '28 de Abril, 2026', en: 'April 28, 2026' },
    title: {
      es: 'Interfaz y Privacidad',
      en: 'Interface & Privacy'
    },
    type: 'patch',
    changes: {
      es: [
        'Nueva pestaña de Notas de Versión accesible desde el botón superior.',
        'Optimización de la barra lateral: se eliminó navegación redundante.',
        'Mejoras en la privacidad del usuario en la interfaz.',
        'Corrección de rutas de importación en el componente principal.'
      ],
      en: [
        'New Release Notes tab accessible from the top button.',
        'Sidebar optimization: removed redundant navigation entries.',
        'UI user privacy improvements.',
        'Fixed import paths in the main component.'
      ]
    }
  },
  {
    version: 'v1.0.3',
    date: { es: '28 de Abril, 2026', en: 'April 28, 2026' },
    title: {
      es: 'Sistema de Actualizaciones',
      en: 'Auto-Update System'
    },
    type: 'major',
    changes: {
      es: [
        'Implementación de GitHub Actions para builds automáticos.',
        'Sistema de auto-update: el launcher ahora detecta nuevas versiones al iniciar.',
        'Instalador oficial de Windows (.exe) generado y firmado.',
        'Corrección de errores en la gestión de dependencias de Node.'
      ],
      en: [
        'GitHub Actions workflow for automated builds.',
        'Auto-update system: the launcher now detects new versions on startup.',
        'Official Windows installer (.exe) generated and packaged.',
        'Fixed Node dependency management issues.'
      ]
    }
  },
  {
    version: 'v1.0.2',
    date: { es: '27 de Abril, 2026', en: 'April 27, 2026' },
    title: {
      es: 'Autenticación Segura',
      en: 'Secure Authentication'
    },
    type: 'minor',
    changes: {
      es: [
        'Integración con Microsoft Auth (Xbox Live) para cuentas Premium.',
        'Nuevo gestor multi-cuenta: cambia de usuario sin cerrar el launcher.',
        'Sistema de avatars: ahora se muestra la cara de tu skin en la barra lateral.',
        'Mejora en la seguridad de almacenamiento de tokens.'
      ],
      en: [
        'Microsoft Auth (Xbox Live) integration for Premium accounts.',
        'New multi-account manager: switch users without closing the launcher.',
        'Avatar system: displays your skin face in the sidebar.',
        'Improved token storage security.'
      ]
    }
  },
  {
    version: 'v1.0.1',
    date: { es: '25 de Abril, 2026', en: 'April 25, 2026' },
    title: {
      es: 'Base Técnica',
      en: 'Technical Foundation'
    },
    type: 'patch',
    changes: {
      es: [
        'Soporte inicial para Minecraft Fabric.',
        'Sistema de descarga de librerías y assets optimizado.',
        'Interfaz moderna basada en Tailwind CSS y Zinc Design.'
      ],
      en: [
        'Initial support for Minecraft Fabric.',
        'Optimized libraries and assets download system.',
        'Modern interface built with Tailwind CSS and Zinc Design.'
      ]
    }
  }
]

function getReleaseTypeBadge(type: ChangelogEntry['type']): { label: string; className: string } {
  if (type === 'major') {
    return {
      label: 'Major',
      className: 'border-amber-500/30 bg-amber-500/15 text-amber-400'
    }
  }
  if (type === 'minor') {
    return {
      label: 'Feature',
      className: 'border-sky-500/30 bg-sky-500/15 text-sky-400'
    }
  }
  return {
    label: 'Patch',
    className: 'border-emerald-500/30 bg-emerald-500/15 text-emerald-400'
  }
}

function UpdatesView(): React.JSX.Element {
  const { lang, tr } = useI18n()
  return (
    <div className="mx-auto w-full max-w-3xl pb-12">
      <div className="mb-7">
        <div className="flex items-center gap-2.5">
          <h2 className="text-2xl font-bold tracking-tight text-[var(--app-text)]">
            {tr('Notas de Versión', 'Release Notes')}
          </h2>
          <span className="rounded-full border border-[color:var(--app-accent)]/30 bg-[var(--app-accent-soft)] px-2.5 py-0.5 font-mono text-xs font-semibold text-[var(--app-accent)]">
            {updates[0]?.version}
          </span>
        </div>
        <p className="mt-1 text-xs text-[var(--app-muted)]">
          {tr(
            'Historial de novedades, mejoras y correcciones de Mango Launcher.',
            'History of new features, improvements, and fixes in Mango Launcher.'
          )}
        </p>
      </div>

      <div className="relative space-y-5 pl-6 before:absolute before:bottom-2 before:left-[7px] before:top-2 before:w-px before:bg-[var(--app-border)]">
        {updates.map((update, index) => {
          const badge = getReleaseTypeBadge(update.type)
          const localizedChanges = update.changes[lang]
          return (
            <article key={update.version} className="relative">
              <span
                className={`absolute -left-6 top-5 flex h-3.5 w-3.5 items-center justify-center rounded-full border-2 ${
                  index === 0
                    ? 'border-[var(--app-accent)] bg-[var(--app-accent)] shadow-[0_0_12px_var(--app-glow)]'
                    : 'border-[var(--app-border)] bg-[var(--app-surface)]'
                }`}
              />

              <div
                className={`rounded-2xl border bg-[var(--app-surface)] p-5 transition-colors hover:border-[color:var(--app-accent)] ${
                  index === 0 ? 'border-[color:var(--app-accent)]/50' : 'border-[color:var(--app-border)]'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-sm font-bold text-[var(--app-accent)]">
                      {update.version}
                    </span>
                    <span
                      className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${badge.className}`}
                    >
                      {badge.label}
                    </span>
                    {index === 0 && (
                      <span className="rounded-md bg-[var(--app-accent)] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[var(--app-accent-contrast)]">
                        {tr('Actual', 'Latest')}
                      </span>
                    )}
                  </div>
                  <time className="text-[11px] font-medium text-[var(--app-subtle)]">
                    {update.date[lang]}
                  </time>
                </div>

                <h3 className="mt-2 text-sm font-bold text-[var(--app-text)]">{update.title[lang]}</h3>

                <ul className="mt-3 space-y-1.5">
                  {localizedChanges.map((change, i) => (
                    <li
                      key={i}
                      className="flex items-start gap-2.5 text-xs leading-relaxed text-[var(--app-muted)]"
                    >
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--app-accent)]/70" />
                      <span>{change}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </article>
          )
        })}
      </div>

      <p className="mt-10 text-center text-xs text-[var(--app-subtle)]">
        {tr('Desarrollado por yisusmango 🥭', 'Built by yisusmango 🥭')}
      </p>
    </div>
  )
}

export default UpdatesView
