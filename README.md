# Uciron TCG — Sorteos Live

Mini web **100% front-end** (HTML + CSS + JS puro, sin dependencias ni pasos de build) diseñada con el Kit de Marca 2026 de **Uciron TCG** para realizar sorteos en vivo (Instagram Live, YouTube, Twitch o proyector en Pokéjuntadas).

## Funciones principales

- **Pegado masivo inteligente:** pegá el listado completo desde WhatsApp, Google Sheets, Excel o Notas (`1 - Nombre`, `#12 Nombre`, columnas tabuladas o solo nombres).
- **Animación de ruleta horizontal de alta legibilidad:** pensada para verse nítida en celulares durante un Live, con aleatoriedad criptográfica (`crypto.getRandomValues`), sonidos sintetizados (activables/silenciables) y confeti en colores de marca.
- **Cartel de ganador con control total:**
  - **Eliminar ganador y volver a tirar:** quita al ganador actual del listado activo y lanza una nueva tirada.
  - **Volver a tirar:** mantiene al ganador actual en juego y vuelve a sortear.
  - **Cancelar:** cierra el cartel sin eliminar a nadie y sin volver a girar.
- **Modo Live (tecla `L`):** oculta el panel de carga y deja el escenario limpio centrado con el logo oficial de Uciron TCG.
- **2 paletas oficiales:** `Concursos` (dorado → rosa) y `Principal` (degradado oficial `01`: `#3e44fb` → `#c63ff2` → `#ff51ff`).
- **Guardado automático local:** si refrescás la página sin querer, no perdés ni la lista ni el historial de ganadores.

## Probar en local

Abrí directamente `public/index.html` con doble clic en Chrome o Edge (no requiere servidor ni Node.js).

## Conectar y subir a GitHub

1. Creá un repositorio vacío en [github.com/new](https://github.com/new) (por ejemplo, `uciron-sorteos`, sin inicializar README ni `.gitignore`).
2. Desde esta carpeta ejecutá:

```powershell
git remote add origin https://github.com/TU-USUARIO/uciron-sorteos.git
git branch -M main
git push -u origin main
```

## Publicar en Firebase Hosting

### Opción A — Automático desde GitHub (sin instalar Node ni Firebase CLI en tu PC)
1. Creá un proyecto en [console.firebase.google.com](https://console.firebase.google.com) y activá **Hosting**.
2. En Firebase Console → *Configuración del proyecto* → *Cuentas de servicio* → **Generar nueva clave privada** (descarga un JSON).
3. En tu repo de GitHub → *Settings* → *Secrets and variables* → *Actions*:
   - Agregá el Secret `FIREBASE_SERVICE_ACCOUNT` con el contenido de ese JSON.
   - Agregá la Variable `FIREBASE_PROJECT_ID` con el ID de tu proyecto Firebase.
4. En `.github/workflows/firebase-hosting-deploy.yml`, descomentá el bloque `push:` (o ejecutá el workflow manualmente desde la pestaña *Actions* de GitHub).

### Opción B — Desde tu PC (si instalás Node.js + Firebase CLI)
1. Reemplazá el ID en `.firebaserc` por el ID real de tu proyecto Firebase.
2. Ejecutá:

```powershell
npm install -g firebase-tools
firebase login
firebase deploy --only hosting
```
