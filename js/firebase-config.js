/**
 * firebase-config.js - Configuración de conexión en tiempo real con Firebase Firestore
 *
 * CÓMO ACTIVAR LA NUBE PARA TODA LA PLANTA:
 * 1. Crea un proyecto gratis en https://console.firebase.google.com/ (ver GUIA_FIREBASE.md)
 * 2. Copia aquí tu objeto firebaseConfig dentro de FIREBASE_DEFAULT_CONFIG
 * 3. Sube la carpeta a Netlify / Vercel / GitHub Pages y todos los dispositivos
 *    de la planta quedarán conectados automáticamente sin configurar nada.
 *
 * También puedes pegar tu configuración directamente desde la app:
 * Modo Supervisor -> Opciones / Nube -> Conectar Firebase.
 */

window.FIREBASE_CONFIG_STORAGE_KEY = 'pasteleria_firebase_config_v1';

// Opcional: pega aquí tus credenciales de Firebase para despliegue directo en planta
window.FIREBASE_DEFAULT_CONFIG = null;
/* Ejemplo:
window.FIREBASE_DEFAULT_CONFIG = {
  apiKey: "AIzaSy...",
  authDomain: "tu-proyecto.firebaseapp.com",
  projectId: "tu-proyecto",
  storageBucket: "tu-proyecto.appspot.com",
  messagingSenderId: "1234567890",
  appId: "1:1234567890:web:abcdef123456"
};
*/

window.FirebaseConfigManager = {
  getConfig() {
    if (window.FIREBASE_DEFAULT_CONFIG && window.FIREBASE_DEFAULT_CONFIG.projectId) {
      return {
        config: window.FIREBASE_DEFAULT_CONFIG,
        source: 'file'
      };
    }

    try {
      const raw = localStorage.getItem(window.FIREBASE_CONFIG_STORAGE_KEY);
      if (!raw) return { config: null, source: 'none' };
      const parsed = JSON.parse(raw);
      if (parsed && parsed.projectId && parsed.apiKey) {
        return { config: parsed, source: 'local' };
      }
    } catch (e) {
      console.warn('Configuración Firebase guardada inválida:', e);
    }

    return { config: null, source: 'none' };
  },

  saveLocalConfig(configObj) {
    if (!configObj || !configObj.projectId || !configObj.apiKey) {
      throw new Error('La configuración debe incluir al menos "apiKey" y "projectId".');
    }
    const clean = {
      apiKey: String(configObj.apiKey).trim(),
      authDomain: String(configObj.authDomain || `${configObj.projectId}.firebaseapp.com`).trim(),
      projectId: String(configObj.projectId).trim(),
      storageBucket: String(configObj.storageBucket || '').trim(),
      messagingSenderId: String(configObj.messagingSenderId || '').trim(),
      appId: String(configObj.appId || '').trim()
    };
    localStorage.setItem(window.FIREBASE_CONFIG_STORAGE_KEY, JSON.stringify(clean));
    return clean;
  },

  clearLocalConfig() {
    localStorage.removeItem(window.FIREBASE_CONFIG_STORAGE_KEY);
  },

  /**
   * Permite pegar tanto JSON puro como el bloque JS que entrega la consola de Firebase
   */
  parseConfigInput(rawText) {
    const text = (rawText || '').trim();
    if (!text) throw new Error('Pega el bloque de configuración de Firebase.');

    // Intentar JSON directo primero
    try {
      return JSON.parse(text);
    } catch (_) {
      // Extraer objeto { ... } desde código JS pegado de Firebase Console
      const start = text.indexOf('{');
      const end = text.lastIndexOf('}');
      if (start === -1 || end === -1 || end <= start) {
        throw new Error('No se encontró un bloque { ... } válido.');
      }
      let objBody = text.slice(start, end + 1);
      // Convertir claves sin comillas y comillas simples a JSON válido
      objBody = objBody
        .replace(/\/\/.*$/gm, '')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/([{,]\s*)([a-zA-Z0-9_]+)\s*:/g, '$1"$2":')
        .replace(/'([^']*)'/g, '"$1"')
        .replace(/,\s*}/g, '}');

      try {
        return JSON.parse(objBody);
      } catch (err) {
        throw new Error('No se pudo interpretar la configuración. Asegúrate de copiar el objeto firebaseConfig completo.');
      }
    }
  }
};
