import React from 'react'
import { useI18n } from '../../i18n'

interface ChangelogEntry {
  version: string
  date: string
  title: string
  type: 'major' | 'minor' | 'patch'
  changes: string[]
}

const updates: ChangelogEntry[] = [
  {
    version: 'v1.7.0',
    date: '9 de Diciembre, 2026',
    title: 'Rediseño Visual Completo y Onboarding Interactivo',
    type: 'minor',
    changes: [
      'Rediseño integral de todas las secciones y ventanas (Instancias, Servidores, Skins 3D, Galería, Ajustes, Notas de Versión, Consola, Gestor de Mods y Creador de Instancias) con iconografía vectorial y soporte total para los 7 temas.',
      'Nuevo Onboarding interactivo de 5 pasos estilo Discord con botón Saltar: inicia sesión con Microsoft u Offline ahí mismo, mira tu skin 3D y capas oficiales con Elytra en vivo, elige tu tema en tiempo real y ajusta tu RAM.',
      'Tarjetas de Instancias renovadas con botón explícito Jugar, filtros segmentados por loader y header unificado con acceso directo a Nueva Instancia e Importar .mrpack.',
      'Servidores con latencia (ms) codificada por color, Ajustes compactos con mini-vistas previas de cada tema y Consola con búsqueda en vivo y filtros de errores/avisos.',
      'Modal de Cuentas renderizado en Portal centrado sobre toda la pantalla y detección clara cuando la sesión de Microsoft expira al cargar capas oficiales.'
    ]
  },
  {
    version: 'v1.6.1',
    date: '3 de Diciembre, 2026',
    title: 'Hotfix Servidores, Carga Instantanea de Skins, Previsualizacion de Capas y Escalado Responsivo',
    type: 'patch',
    changes: [
      'Corregido el clic en la pestana Servidores del menu lateral para abrir Servidores Favoritos (Quick Join) correctamente.',
      'Carga instantanea del Gestor de Skins 3D y su biblioteca local con cache en memoria y descarga en paralelo de capas oficiales.',
      'Nueva miniatura pixel-art de cada capa dentro del selector de capas oficiales.',
      'Escalado fluido responsivo en toda la interfaz y diseno mas compacto en Ajustes para reducir el scroll segun el tamano de tu ventana.'
    ]
  },
  {
    version: 'v1.6.0',
    date: '3 de Diciembre, 2026',
    title: 'Capas 3D + Elytra, Servidores Quick Join, Editor de Instancia y Detector de Crashes',
    type: 'minor',
    changes: [
      'Capas oficiales en el Visor 3D de Skins: cambia entre tus capas de Microsoft (o desactivala) y usa el nuevo toggle Capa / Elytra para previsualizar como luce tu capa con Elytra.',
      'Servidores Favoritos (Quick Join): nueva pestana Servidores con ping/jugadores en vivo y boton Entrar directo para abrir Minecraft conectado al servidor en 1 clic.',
      'Boton Unirme en Mango Social: unete directo al servidor publico de un amigo con una instancia compatible sin copiar ni pegar IPs.',
      'Editor de Instancia: renombra tus instancias, cambia el icono, asigna RAM exclusiva por instancia y cambia de loader (Vanilla, Fabric, Forge, Quilt, NeoForge) cuando quieras.',
      'Organizacion de Instancias: fija tus favoritas arriba con estrella, busca por nombre/version y filtra por loader.',
      'Actualizador de Mods en 1 clic desde Modrinth y Detector inteligente de Crashes en espanol con boton directo para desactivar el mod culpable.',
      'Galeria Pro: copia cualquier captura al portapapeles en 1 clic, filtra por todas las instancias y navega con flechas del teclado.',
      'Tema Mango como tema principal por defecto + 4 nuevos temas visuales (Esmeralda, End, Diamante y Nether), deteccion de RAM real de tu PC, minimizar al jugar, control de volumen social y Limpiador de Espacio en Disco en 1 clic.'
    ]
  },
  {
    version: 'v1.5.1',
    date: '3 de Diciembre, 2026',
    title: 'Parche de Seguridad y Proteccion del Cliente',
    type: 'patch',
    changes: [
      'Blindaje del importador de modpacks (.mrpack) y extraccion de archivos para prevenir inyeccion de comandos mediante nombres de archivo manipulados.',
      'Restriccion estricta del protocolo interno mango-file y de enlaces externos (solo http/https) para proteger tus archivos locales.',
      'Proteccion anti-path-traversal al activar o eliminar mods y limite de sockets simultaneos en tuneles P2P locales.'
    ]
  },
  {
    version: 'v1.5.0',
    date: '2 de Diciembre, 2026',
    title: 'Skins 3D, Shaders, Resource Packs, .mrpack y Parties',
    type: 'minor',
    changes: [
      'Gestor de Skins 3D integrado: previsualiza tu skin en 3D con animaciones (Quieto, Caminar, Correr), guarda tus skins favoritas en tu biblioteca local, importa por PNG o username de Minecraft y aplicala en 1 clic a tu cuenta Microsoft.',
      'Instalador de Shaders y Resource Packs desde Modrinth dentro del gestor de cada instancia, con instalacion automatica de Iris u Oculus si tu instancia aun no tiene motor de shaders.',
      'Importador local de modpacks .mrpack (Modrinth / Prism): arrastra y suelta un archivo .mrpack en Instancias o usa el boton Importar .mrpack para crear la instancia automaticamente.',
      'Parties / Chat Grupal: crea grupos de hasta 8 amigos, chatea en tiempo real y usa el boton "Invitar a toda la party" para llevar a todo tu grupo a tu servidor o mundo LAN P2P en 1 clic.',
      'Compartir Instancias / Modpacks por Chat (1 clic): manda tus instancias con sus mods de Modrinth a un amigo o party para que la instalen en 1 clic.',
      'Compartir capturas de la Galeria directo en el chat social (1-a-1 o en party) con vista ampliada al hacer clic.'
    ]
  },
  {
    version: 'v1.4.3',
    date: '1 de Diciembre, 2026',
    title: 'Fix WebRTC P2P en Windows (mDNS) y Diagnostico',
    type: 'patch',
    changes: [
      'Desactivado el ocultamiento mDNS (.local) en Electron para que los candidatos ICE locales IPv4 conecten al instante en Windows y redes locales.',
      'Mensajes de diagnostico claros si el tunel P2P falla (indicando si falto respuesta del anfitrion o si el NAT/firewall bloqueo ICE).'
    ]
  },
  {
    version: 'v1.4.2',
    date: '1 de Diciembre, 2026',
    title: 'Hotfix Conexion P2P WebRTC',
    type: 'patch',
    changes: [
      'Corregida condicion de carrera en la senalizacion WebRTC donde los candidatos ICE locales podian llegar antes del offer y dejar el tunel atascado en "Conectando...".',
      'La IP local del tunel (127.0.0.1:puerto) ahora se muestra unicamente cuando el tunel P2P esta conectado y listo, junto con un timeout de 15s si existe NAT estricto.'
    ]
  },
  {
    version: 'v1.4.1',
    date: '1 de Diciembre, 2026',
    title: 'Hotfix Deteccion de Mundos LAN',
    type: 'patch',
    changes: [
      'Corregida la deteccion automatica de mundos abiertos en LAN en Minecraft 1.19 a 1.21.8+ (ahora detecta "Started serving on <puerto>" independientemente del idioma).',
      'Se agrego un campo de respaldo manual en el panel Social por si algun mod cambia el mensaje de LAN en los logs.'
    ]
  },
  {
    version: 'v1.4.0',
    date: '1 de Diciembre, 2026',
    title: 'Mango World Share (Mundos Singleplayer a Multiplayer)',
    type: 'minor',
    changes: [
      'Comparte tus mundos Singleplayer por P2P directo (WebRTC): abre tu mundo en LAN, invita a tus amigos desde el panel Social y conectense directamente PC a PC sin abrir puertos ni instalar mods (funciona incluso en Vanilla).',
      'Soporte nativo para e4mc: deteccion automatica de dominios *.e4mc.link al abrir en LAN y boton de 1 clic para instalar e4mc en instancias con loader (Fabric, Forge, NeoForge, Quilt) cuando algun amigo tiene NAT estricto.',
      'Tarjeta de tunel P2P activo para el invitado con IP local lista (127.0.0.1:puerto), boton Copiar IP y boton para lanzar una instancia compatible en 1 clic.'
    ]
  },
  {
    version: 'v1.3.0',
    date: '1 de Diciembre, 2026',
    title: 'Chat Directo, Servidores en Vivo e Invitaciones',
    type: 'minor',
    changes: [
      'Chat directo 1 a 1 integrado en el panel de Amigos con indicador de escribiendo, historial y checks de Visto (✓ / ✓✓) con privacidad reciproca estilo WhatsApp configurable en Ajustes.',
      'Deteccion automatica del servidor multijugador de Minecraft en el que estas jugando (con toggle de privacidad en Ajustes), boton Copiar IP y boton para lanzar una instancia compatible en 1 clic.',
      'Sistema de invitaciones de servidor en tiempo real para invitar amigos conectados a tu partida.',
      'Nuevos modos de presencia: Disponible, No molestar (silencia toasts y sonidos) e Invisible, ademas de nota de estado personalizada.',
      'Badge de notificaciones en la barra lateral sobre el boton de Amigos para ver mensajes sin leer, solicitudes e invitaciones pendientes.',
      'Tarjeta de perfil rapido al tocar a un amigo (skin de cuerpo completo, tipo Premium/Offline, fecha de amistad) y sistema completo de bloqueo/desbloqueo de usuarios.'
    ]
  },
  {
    version: 'v1.2.4',
    date: '1 de Diciembre, 2026',
    title: 'Presencia Social en Tiempo Real y Estabilidad',
    type: 'patch',
    changes: [
      'Presencia en tiempo real mas precisa: los amigos pasan a Desconectado al instante al cerrar el launcher y la ultima vez visto ahora respeta correctamente la zona horaria local (UTC).',
      'El estado Jugando ahora se activa cuando Minecraft arranca realmente y soporta multiples instancias abiertas al mismo tiempo.',
      'Eliminar un amigo ahora actualiza la lista en tiempo real en ambos lados sin esperar al refresco periodico.',
      'Conexion social mas ligera y estable: se elimino el trafico duplicado entre Socket.IO y heartbeat HTTP, evitando reconexiones innecesarias.',
      'Mayor seguridad en perfiles offline: las cuentas nuevas ahora requieren una password minima de 8 caracteres.'
    ]
  },
  {
    version: 'v1.2.3',
    date: '3 de Junio, 2026',
    title: 'Heartbeat Social Estable',
    type: 'patch',
    changes: [
      'El contador de usuarios online ahora usa un heartbeat autenticado para marcar presencia incluso si el socket tarda en conectarse.',
      'Mejor estabilidad del indicador online al abrir el launcher instalado, sin depender de abrir otro cliente o el modo desarrollo.',
      'El backend social ahora combina sockets activos y heartbeats recientes para calcular usuarios conectados de forma mas confiable.'
    ]
  },
  {
    version: 'v1.2.2',
    date: '3 de Junio, 2026',
    title: 'Hotfix del Contador Online',
    type: 'patch',
    changes: [
      'Correccion del indicador de usuarios online para que actualice correctamente al abrir el launcher sin depender de abrir el panel social.',
      'La conexion social ahora reenvia la presencia y refresca estadisticas al conectarse o reconectarse.',
      'Mejor compatibilidad de la conexion social en produccion usando WebSocket con fallback, evitando que Cloudflare o una reconexion lenta dejen el contador en cero.'
    ]
  },
  {
    version: 'v1.2.1',
    date: '3 de Junio, 2026',
    title: 'Seguridad Social e Indicador Online',
    type: 'patch',
    changes: [
      'Nuevo indicador de usuarios online en la vista de Instancias, con pulso verde para mostrar actividad global del launcher.',
      'Almacenamiento local mas seguro: los datos sensibles de autenticacion y sesion social ahora se guardan cifrados cuando el sistema lo permite.',
      'Sistema social mas blindado: validaciones mas estrictas, limites contra abuso y conexiones preparadas para un backend con reglas de seguridad mas solidas.',
      'Mejoras internas para reducir riesgos al manejar tokens, sesiones Premium y perfiles sociales dentro del launcher.'
    ]
  },
  {
    version: 'v1.2.0',
    date: '25 de Mayo, 2026',
    title: 'Sistema Social, Temas y Experiencia Pulida',
    type: 'major',
    changes: [
      'Nuevo sistema social integrado: panel lateral de amigos, solicitudes, presencia en vivo, feed social y notificaciones elegantes dentro del launcher.',
      'Perfiles sociales más seguros: las cuentas Premium se vinculan con la cuenta de Minecraft y las cuentas Offline quedan limitadas por instalación para evitar perfiles duplicados.',
      'Rediseño visual completo en Ajustes, Gestor de Mods, Creación de Instancias y Galería, con mejor soporte para los temas Oscuro, Claro y Mango.',
      'Nuevo selector de iconos para instancias: presets estilo Minecraft, subida de imagen propia y vista previa directa en las tarjetas.',
      'Mejoras de estabilidad en Forge moderno, descarga de assets con nombres legibles y sistema de sonidos/notificaciones más confiable.'
    ]
  },
  {
    version: 'v1.1.2',
    date: '30 de Abril, 2026',
    title: 'Descargas Ultrarrápidas y Nuevo Gestor de Mods',
    type: 'minor',
    changes: [
      'Corrección definitiva en el motor de Modrinth: el instalador ahora procesa correctamente los formatos de versión, garantizando la descarga de todos los mods (.jar) y sus dependencias sin falsos positivos.',
      'Optimización extrema en la descarga de instancias: reestructuración del gestor de red para que los assets y versiones de Minecraft se descarguen a máxima velocidad sin cuellos de botella.',
      'Rediseño total del Gestor de Mods: nueva interfaz de usuario (UI) más limpia, moderna e intuitiva para administrar tu colección de forma más fluida.'
    ]
  },
  {
    version: 'v1.1.1',
    date: '29 de Abril, 2026',
    title: 'Actualización de Mods: Modrinth y Estado de Ventana',
    type: 'major',
    changes: [
      'Integración total con la API de Modrinth: busca e instala miles de mods directamente desde el launcher.',
      'Motor de dependencias inteligente: el instalador ahora detecta y descarga automáticamente los mods requeridos (ej. Sodium al instalar Iris).',
      'Sistema de notificaciones "Mango Toast": avisos elegantes y animados con auto-cierre de 3 segundos que detallan los archivos instalados.',
      'Persistencia de Ventana: el launcher ahora recuerda su tamaño y resolución; se abrirá exactamente como lo cerraste.',
      'Seguridad de Instancias: bloqueo automático del gestor de mods en versiones Vanilla para evitar errores de compatibilidad.',
      'Acceso rápido a archivos: nuevo botón "Abrir Carpeta de Mods" dentro del gestor para ir directo al directorio de mods de la instancia.',
      'Gestión local avanzada: permite activar, desactivar o eliminar permanentemente archivos .jar desde la interfaz.'
    ]
  },
  {
    version: 'v1.0.10',
    date: '29 de Abril, 2026',
    title: 'Refactor de Ajustes y Corrección de Rutas',
    type: 'patch',
    changes: [
      'Corrección crítica en el ruteo del directorio de datos: el botón de "Abrir Carpeta" ahora dirige exactamente a la raíz en Roaming de forma dinámica.',
      'Rediseño completo de la vista de Ajustes, eliminando información redundante para una interfaz más limpia y profesional.',
      'Reimplementación de los selectores deslizantes (sliders) dinámicos para la asignación de memoria RAM.',
      'Ajuste en la comunicación IPC y tipado estricto (TypeScript) para garantizar la ejecución segura de operaciones del sistema.'
    ]
  },
  {
    version: 'v1.0.9',
    date: '29 de Abril, 2026',
    title: 'Mantenimiento Técnico y Ventanas Nativas',
    type: 'minor',
    changes: [
      'Implementación de Log Cleaner individual: ahora puedes borrar archivos .log.gz de cada instancia para liberar espacio.',
      'Sistema de Playtime funcional: registro y acumulación precisa del tiempo de juego por sesión en cada instancia.',
      'Nuevo motor de creación en ventana nativa: interfaz panorámica independiente de 1100px para una mejor gestión visual.',
      'Asignación inteligente de nombres: el sistema sugiere automáticamente el nombre de la versión si el campo se deja vacío.',
      'Soporte avanzado para Fabric: integración directa con metadatos oficiales para mostrar versiones y fechas exactas.',
      'Refactorización estética: nueva visualización de sugerencias (ghost text) con opacidad reducida en campos de configuración.',
      'Arquitectura multiproceso: implementación de ruteo por Hash para gestionar ventanas secundarias de forma eficiente.'
    ]
  },
  {
    version: 'v1.0.8',
    date: '28 de Abril, 2026',
    title: 'Galería de Capturas y Motor de Imágenes',
    type: 'minor',
    changes: [
      'Implementación del Screenshots Manager: visualiza tus capturas de Minecraft directamente desde el launcher.',
      'Nuevo protocolo nativo "mango-file": carga optimizada de imágenes locales sin restricciones de seguridad de Chromium.',
      'Sistema de reparación de rutas en Windows para asegurar la carga correcta de archivos desde AppData.',
      'Gestión de archivos: botones dedicados para borrar capturas y abrir la carpeta de screenshots en el explorador.',
      'Mejora en Discord RPC: estado dinámico "Viendo sus Capturas" al navegar por la galería.'
    ]
  },  
  {
    version: 'v1.0.7',
    date: '28 de Abril, 2026',
    title: 'Discord Rich Presence: Conectando a los Panas',
    type: 'minor',
    changes: [
      'Integración nativa con Discord Rich Presence (RPC) para mostrar tu estado en tiempo real.',
      'Estados dinámicos al navegar: Discord ahora muestra si estás configurando el motor, explorando mods o gestionando instancias.',
      'Telemetría de juego en vivo: Al abrir Minecraft, tu perfil mostrará el nombre de la instancia, la versión exacta y el modloader (Vanilla/Fabric).',
      'Integración del icono oficial de Mango Launcher en el perfil de usuario de Discord.'
    ]
  },  
  {
    version: 'v1.0.6',
    date: '28 de Abril, 2026',
    title: 'Telemetría y Control Total',
    type: 'major',
    changes: [
      'Implementación de Mango Terminal: Consola de logs en tiempo real para monitorear el arranque de Minecraft y detectar errores de mods.',
      'Nuevo sistema de notificaciones "Mango Toast" para actualizaciones de la aplicación, eliminando ventanas nativas del sistema.',
      'Panel lateral expandido con acceso directo a la consola técnica (>_).',
      'Optimización del consumo de memoria al limitar el historial de logs en el frontend.',
      'Mejoras en el auto-scroll de la terminal y resaltado de errores en color rojo.'
    ]
  },  
  {
    version: 'v1.0.5',
    date: '28 de Abril, 2026',
    title: 'Interfaz',
    type: 'patch',
    changes: [
      'Nuevo dialogo para el autoupdater.',
    ]
  },  
  {
    version: 'v1.0.4',
    date: '28 de Abril, 2026',
    title: 'Interfaz y Privacidad',
    type: 'patch',
    changes: [
      'Nueva pestaña de Notas de Versión accesible desde el botón superior.',
      'Optimización de la barra lateral: se eliminó navegación redundante.',
      'Mejoras en la privacidad del usuario en la interfaz.',
      'Corrección de rutas de importación en el componente principal.'
    ]
  },  
  {
    version: 'v1.0.3',
    date: '28 de Abril, 2026',
    title: 'Sistema de Actualizaciones',
    type: 'major',
    changes: [
      'Implementación de GitHub Actions para builds automáticos.',
      'Sistema de auto-update: el launcher ahora detecta nuevas versiones al iniciar.',
      'Instalador oficial de Windows (.exe) generado y firmado.',
      'Corrección de errores en la gestión de dependencias de Node.'
    ]
  },
  {
    version: 'v1.0.2',
    date: '27 de Abril, 2026',
    title: 'Autenticación Segura',
    type: 'minor',
    changes: [
      'Integración con Microsoft Auth (Xbox Live) para cuentas Premium.',
      'Nuevo gestor multi-cuenta: cambia de usuario sin cerrar el launcher.',
      'Sistema de avatars: ahora se muestra la cara de tu skin en la barra lateral.',
      'Mejora en la seguridad de almacenamiento de tokens.'
    ]
  },
  {
    version: 'v1.0.1',
    date: '25 de Abril, 2026',
    title: 'Base Técnica',
    type: 'patch',
    changes: [
      'Soporte inicial para Minecraft Fabric.',
      'Sistema de descarga de librerías y assets optimizado.',
      'Interfaz moderna basada en Tailwind CSS y Zinc Design.'
    ]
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
  const { tr } = useI18n()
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
                  <time className="text-[11px] font-medium text-[var(--app-subtle)]">{update.date}</time>
                </div>

                <h3 className="mt-2 text-sm font-bold text-[var(--app-text)]">{update.title}</h3>

                <ul className="mt-3 space-y-1.5">
                  {update.changes.map((change, i) => (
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
