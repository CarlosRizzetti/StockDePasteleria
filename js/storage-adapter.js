/**
 * storage-adapter.js - Adaptador de persistencia dual (Firebase Firestore en tiempo real + LocalStorage)
 * Permite operar sin configuración en modo local y escalar a tiempo real multiusuario al instante.
 */

class StorageAdapter {
  constructor() {
    this.localKey = 'stock_pasteleria_app_v3';
    this.mode = 'local'; // 'local' | 'connecting' | 'cloud' | 'error'
    this.errorMessage = '';
    this.db = null;
    this.unsubscribers = [];
    this.statusListeners = [];
    this.remoteUpdateHandler = null;
    this.syncDebounceTimers = {};
    this.lastSyncAt = null;
    this.projectId = null;
    this.collectionPrefix = 'pasteleria_planta';
  }

  subscribeStatus(cb) {
    this.statusListeners.push(cb);
    cb(this.getStatus());
  }

  notifyStatus() {
    const status = this.getStatus();
    this.statusListeners.forEach(cb => {
      try {
        cb(status);
      } catch (e) {
        console.error('Error en listener de estado:', e);
      }
    });
  }

  getStatus() {
    return {
      mode: this.mode,
      projectId: this.projectId,
      lastSyncAt: this.lastSyncAt,
      errorMessage: this.errorMessage,
      sdkAvailable: typeof window.firebase !== 'undefined' && typeof window.firebase.firestore === 'function'
    };
  }

  /* ====================================================
     CAPA LOCAL (Fallback y caché instantánea)
  ==================================================== */
  loadLocal() {
    try {
      const raw = localStorage.getItem(this.localKey);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      console.error('Error leyendo LocalStorage:', e);
      return null;
    }
  }

  saveLocal(data) {
    try {
      localStorage.setItem(this.localKey, JSON.stringify(data));
    } catch (e) {
      console.error('Error escribiendo LocalStorage:', e);
    }
  }

  clearLocal() {
    localStorage.removeItem(this.localKey);
  }

  /* ====================================================
     CAPA NUBE (FIREBASE FIRESTORE EN TIEMPO REAL)
  ==================================================== */
  async initCloud(onRemoteUpdate, getInitialDataFn) {
    this.remoteUpdateHandler = onRemoteUpdate;
    this.detachListeners();

    const { config } = window.FirebaseConfigManager.getConfig();
    if (!config) {
      this.mode = 'local';
      this.projectId = null;
      this.errorMessage = '';
      this.notifyStatus();
      return false;
    }

    if (typeof window.firebase === 'undefined' || typeof window.firebase.firestore !== 'function') {
      this.mode = 'error';
      this.errorMessage = 'Sin conexión al SDK de Firebase (trabajando en caché local).';
      this.notifyStatus();
      return false;
    }

    try {
      this.mode = 'connecting';
      this.projectId = config.projectId;
      this.errorMessage = '';
      this.notifyStatus();

      let app;
      const existingApps = window.firebase.apps || [];
      const namedApp = existingApps.find(a => a.name === 'pasteleriaCloud');
      if (namedApp) {
        await namedApp.delete();
      }
      app = window.firebase.initializeApp(config, 'pasteleriaCloud');
      this.db = app.firestore();

      // Activar caché offline para resistencia a cortes de WiFi en planta
      try {
        await this.db.enablePersistence({ synchronizeTabs: true });
      } catch (persistErr) {
        // Ignorar si ya estaba activa o múltiples pestañas no compatibles
        if (persistErr.code !== 'failed-precondition' && persistErr.code !== 'unimplemented') {
          console.warn('Persistencia offline Firestore:', persistErr.message);
        }
      }

      const catalogRef = this.db.collection(this.collectionPrefix).doc('catalog');
      const daysColRef = this.db.collection(`${this.collectionPrefix}_days`);

      // Verificar si la base está vacía; si lo está, sembrar datos actuales
      const initialSnap = await catalogRef.get();
      if (!initialSnap.exists && typeof getInitialDataFn === 'function') {
        const seed = getInitialDataFn();
        await this.pushFullStateToCloud(seed);
      }

      // Escuchar cambios en tiempo real del catálogo y configuración
      const unsubCatalog = catalogRef.onSnapshot(
        (docSnap) => {
          if (!docSnap.exists) return;
          const remoteCatalog = docSnap.data();
          this.mode = 'cloud';
          this.lastSyncAt = new Date().toISOString();
          this.errorMessage = '';
          this.notifyStatus();

          if (this.remoteUpdateHandler) {
            this.remoteUpdateHandler({
              type: 'catalog',
              payload: remoteCatalog,
              fromCache: docSnap.metadata.fromCache
            });
          }
        },
        (err) => {
          console.error('Error Firestore catalog listener:', err);
          this.mode = 'error';
          this.errorMessage = `Error Firestore: ${err.message}`;
          this.notifyStatus();
        }
      );

      // Escuchar cambios en tiempo real de los registros diarios
      const unsubDays = daysColRef.onSnapshot(
        (querySnap) => {
          const daysMap = {};
          querySnap.forEach((doc) => {
            daysMap[doc.id] = doc.data();
          });
          this.mode = 'cloud';
          this.lastSyncAt = new Date().toISOString();
          this.errorMessage = '';
          this.notifyStatus();

          if (this.remoteUpdateHandler) {
            this.remoteUpdateHandler({
              type: 'days',
              payload: daysMap,
              fromCache: querySnap.metadata.fromCache
            });
          }
        },
        (err) => {
          console.error('Error Firestore days listener:', err);
          this.mode = 'error';
          this.errorMessage = `Error sincronizando días: ${err.message}`;
          this.notifyStatus();
        }
      );

      this.unsubscribers.push(unsubCatalog, unsubDays);
      return true;
    } catch (e) {
      console.error('Fallo inicializando Firebase:', e);
      this.mode = 'error';
      this.errorMessage = e.message || 'No se pudo conectar a Firebase.';
      this.notifyStatus();
      return false;
    }
  }

  detachListeners() {
    this.unsubscribers.forEach(fn => {
      try {
        fn();
      } catch (_) {}
    });
    this.unsubscribers = [];
  }

  async pushFullStateToCloud(data) {
    if (!this.db) return;
    const now = new Date().toISOString();
    const batch = this.db.batch();

    const catalogRef = this.db.collection(this.collectionPrefix).doc('catalog');
    batch.set(catalogRef, {
      pastryBases: data.pastryBases || [],
      productsCatering: data.productsCatering || [],
      productsSalida: data.productsSalida || [],
      settings: data.settings || { supervisorPin: '1234', plantName: 'Planta Pastelería' },
      updatedAt: now
    });

    const days = data.dailyRecords || {};
    Object.keys(days).forEach(dateKey => {
      const dayRef = this.db.collection(`${this.collectionPrefix}_days`).doc(dateKey);
      batch.set(dayRef, {
        ...days[dateKey],
        date: dateKey,
        updatedAt: now
      });
    });

    await batch.commit();
    this.lastSyncAt = now;
    this.notifyStatus();
  }

  saveCatalogToCloud(data) {
    if (!this.db || this.mode === 'local') return;
    clearTimeout(this.syncDebounceTimers.catalog);
    this.syncDebounceTimers.catalog = setTimeout(async () => {
      try {
        const now = new Date().toISOString();
        await this.db.collection(this.collectionPrefix).doc('catalog').set({
          pastryBases: data.pastryBases || [],
          productsCatering: data.productsCatering || [],
          productsSalida: data.productsSalida || [],
          settings: data.settings || {},
          updatedAt: now
        });
        this.lastSyncAt = now;
        this.notifyStatus();
      } catch (e) {
        console.error('Error guardando catálogo en Firestore:', e);
        this.errorMessage = `Error al guardar: ${e.message}`;
        this.notifyStatus();
      }
    }, 180);
  }

  saveDayToCloud(dateKey, dayRecord) {
    if (!this.db || this.mode === 'local' || !dateKey) return;
    const timerKey = `day_${dateKey}`;
    clearTimeout(this.syncDebounceTimers[timerKey]);
    this.syncDebounceTimers[timerKey] = setTimeout(async () => {
      try {
        const now = new Date().toISOString();
        await this.db.collection(`${this.collectionPrefix}_days`).doc(dateKey).set({
          ...dayRecord,
          date: dateKey,
          updatedAt: now
        });
        this.lastSyncAt = now;
        this.notifyStatus();
      } catch (e) {
        console.error(`Error guardando día ${dateKey} en Firestore:`, e);
        this.errorMessage = `Error al guardar día: ${e.message}`;
        this.notifyStatus();
      }
    }, 150);
  }
}

window.storageAdapter = new StorageAdapter();
