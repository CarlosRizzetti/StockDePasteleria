# Guía Rápida: Conectar Stock de Pastelería en Tiempo Real (Firebase + Web)

Esta guía te permite activar la **sincronización en vivo gratuita** entre tu PC de supervisión y los celulares/tablets del personal de pastelería en **5 minutos**.

---

## Paso 1: Crear tu proyecto gratuito en Firebase
1. Entrá a [https://console.firebase.google.com/](https://console.firebase.google.com/) con tu cuenta de Google.
2. Hacé clic en **Agregar proyecto** (ej. `stock-pasteleria-planta`).
3. Desactivá Google Analytics (no hace falta) y tocá **Crear proyecto**.

## Paso 2: Activar la base de datos Firestore
1. En el menú izquierdo, entrá a **Compilación → Firestore Database**.
2. Tocá **Crear base de datos**.
3. Elegí la ubicación más cercana (ej. `southamerica-east1` São Paulo).
4. Elegí **Comenzar en modo de prueba** (o pegá las reglas de abajo) y hacé clic en **Crear**.

> **Reglas recomendadas (Pestaña "Reglas" en Firestore):**
> Para evitar que caduque el modo de prueba a los 30 días, podés configurar reglas dedicadas solo a las colecciones de la planta:
> ```
> rules_version = '2';
> service cloud.firestore {
>   match /databases/{database}/documents {
>     match /pasteleria_planta/{docId} {
>       allow read, write: if true;
>     }
>     match /pasteleria_planta_days/{dateKey} {
>       allow read, write: if true;
>     }
>   }
> }
> ```
> *(Guardá con **Publicar**).*

## Paso 3: Copiar las credenciales web (`firebaseConfig`)
1. En Firebase Console, tocá el ícono de engranaje (**Configuración del proyecto**).
2. Bajá hasta **Tus apps** y tocá el ícono web `</>`.
3. Poné un nombre (ej. `Web Pastelería`) y tocá **Registrar app**.
4. Vas a ver un bloque parecido a este:
```js
const firebaseConfig = {
  apiKey: "AIzaSy...",
  authDomain: "stock-pasteleria-planta.firebaseapp.com",
  projectId: "stock-pasteleria-planta",
  storageBucket: "stock-pasteleria-planta.appspot.com",
  messagingSenderId: "1234567890",
  appId: "1:1234567890:web:abcdef123456"
};
```

## Paso 4: Conectar la aplicación (2 opciones)

### Opción A — Para que todos los dispositivos entren directo sin configurar nada (Recomendada para planta)
1. Abrí el archivo `js/firebase-config.js` en esta carpeta.
2. Reemplazá `window.FIREBASE_DEFAULT_CONFIG = null;` por tu bloque:
```js
window.FIREBASE_DEFAULT_CONFIG = {
  apiKey: "AIzaSy...",
  authDomain: "stock-pasteleria-planta.firebaseapp.com",
  projectId: "stock-pasteleria-planta",
  storageBucket: "stock-pasteleria-planta.appspot.com",
  messagingSenderId: "1234567890",
  appId: "1:1234567890:web:abcdef123456"
};
```
3. Guardá el archivo.

### Opción B — Probar desde la misma página
1. Abrí `index.html`, tocá **🔒 Supervisor** (PIN inicial: `1234`) y luego **Opciones**.
2. Pegá el bloque `firebaseConfig` en el recuadro de Firebase y tocá **Conectar a Firebase**.
3. El indicador superior cambiará a **🟢 En vivo**.

---

## Paso 5: Publicar gratis para que el personal entre desde el celular o tablet
1. Entrá a [https://app.netlify.com/drop](https://app.netlify.com/drop) (gratis).
2. Arrastrá la carpeta completa **`Stock de pasteleria`** al navegador.
3. En 10 segundos te da un link permanente (ej. `https://pasteleria-planta.netlify.app`).
4. Compartí ese link (o imprimí un QR en el sector) para que el personal abra la página desde cualquier celular o tablet y cargue el stock en vivo.
