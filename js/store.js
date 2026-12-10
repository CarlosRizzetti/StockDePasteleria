/**
 * store.js - Gestión de estado reactivo, historial diario por fecha y catálogo de Pastelería
 * Soporta sincronización en tiempo real vía StorageAdapter (Firebase Firestore / LocalStorage)
 */

window.DateUtils = {
  toDateKey(dateObj = new Date()) {
    const d = new Date(dateObj);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  },

  fromDateKey(dateKey) {
    const [y, m, d] = (dateKey || '').split('-').map(Number);
    if (!y || !m || !d) return new Date();
    return new Date(y, m - 1, d, 12, 0, 0);
  },

  addDays(dateKey, delta) {
    const d = this.fromDateKey(dateKey);
    d.setDate(d.getDate() + delta);
    return this.toDateKey(d);
  },

  getTodayKey() {
    return this.toDateKey(new Date());
  },

  getWeekDates(referenceDateKey) {
    const ref = this.fromDateKey(referenceDateKey || this.getTodayKey());
    const jsDay = ref.getDay(); // 0 Dom, 1 Lun ... 6 Sab
    const diffToMonday = jsDay === 0 ? -6 : 1 - jsDay;
    const monday = new Date(ref);
    monday.setDate(ref.getDate() + diffToMonday);

    const names = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
    const shorts = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
    const keys = ['lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado', 'domingo'];

    return names.map((name, idx) => {
      const cur = new Date(monday);
      cur.setDate(monday.getDate() + idx);
      const dk = this.toDateKey(cur);
      return {
        dateKey: dk,
        dayKey: keys[idx],
        name,
        short: shorts[idx],
        dayNum: cur.getDate(),
        monthNum: cur.getMonth() + 1,
        shortDate: `${String(cur.getDate()).padStart(2, '0')}/${String(cur.getMonth() + 1).padStart(2, '0')}`
      };
    });
  },

  formatLong(dateKey) {
    const d = this.fromDateKey(dateKey);
    const str = d.toLocaleDateString('es-AR', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    });
    return str.charAt(0).toUpperCase() + str.slice(1);
  },

  formatShort(dateKey) {
    const d = this.fromDateKey(dateKey);
    const str = d.toLocaleDateString('es-AR', {
      weekday: 'short',
      day: '2-digit',
      month: '2-digit'
    });
    return str.charAt(0).toUpperCase() + str.slice(1);
  },

  formatTime(isoString) {
    if (!isoString) return '';
    try {
      const d = new Date(isoString);
      return d.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' });
    } catch (_) {
      return '';
    }
  }
};

function buildInitialData() {
  const pastryBases = [
    // Cuadrados / Planchas
    { id: 'base_brownie', name: 'Cuadradito Brownie', category: 'Cuadrados', unit: 'unidades', minStock: 0 },
    { id: 'base_pastafrola', name: 'Cuadradito Pasta Frola', category: 'Cuadrados', unit: 'unidades', minStock: 0 },
    { id: 'base_ricota_ddl', name: 'Cuadradito Ricota y DDL', category: 'Cuadrados', unit: 'unidades', minStock: 0 },
    { id: 'base_batata', name: 'Cuadradito de Batata', category: 'Cuadrados', unit: 'unidades', minStock: 0 },
    { id: 'base_ddl', name: 'Cuadradito Dulce de Leche', category: 'Cuadrados', unit: 'unidades', minStock: 0 },
    { id: 'base_ddl_coco', name: 'Cuadradito DDL y Coco', category: 'Cuadrados', unit: 'unidades', minStock: 0 },
    { id: 'base_manzana', name: 'Cuadradito de Manzana', category: 'Cuadrados', unit: 'unidades', minStock: 0 },
    { id: 'base_pie_manzana', name: 'Cuadradito Pie de Manzana c/ Tapa', category: 'Cuadrados', unit: 'unidades', minStock: 0 },
    { id: 'base_carrot_cake', name: 'Carrot Cake', category: 'Cuadrados', unit: 'unidades', minStock: 0 },

    // Postres Fríos
    { id: 'base_chocotorta', name: 'Cuadradito Chocotorta', category: 'Postres Fríos', unit: 'unidades', minStock: 0 },
    { id: 'base_cheesecake_limon', name: 'Cheesecake de Limón', category: 'Postres Fríos', unit: 'unidades', minStock: 0 },

    // Individuales / Cookies
    { id: 'base_alfajor_cookie', name: 'Alfajor Cookie', category: 'Individuales', unit: 'unidades', minStock: 0 },
    { id: 'base_cookie_cacao', name: 'Cookie Cacao, Mascabo y Nuez', category: 'Individuales', unit: 'unidades', minStock: 0 },

    // Budines Enteros (x 5 raciones)
    { id: 'base_budin_marmolado', name: 'Budín Marmolado (Entero x5)', category: 'Budines Enteros', unit: 'unidades', minStock: 0 },
    { id: 'base_budin_choc_ddl', name: 'Budín Chocolate c/ Corazón DDL (Entero x5)', category: 'Budines Enteros', unit: 'unidades', minStock: 0 },
    { id: 'base_budin_banana_ddl', name: 'Budín Banana c/ Choc. y DDL (Entero x5)', category: 'Budines Enteros', unit: 'unidades', minStock: 0 },
    { id: 'base_budin_coco', name: 'Budín de Coco (Entero x5)', category: 'Budines Enteros', unit: 'unidades', minStock: 0 },
    { id: 'base_budin_limon', name: 'Budín de Limón (Entero x5)', category: 'Budines Enteros', unit: 'unidades', minStock: 0 },
    { id: 'base_budin_limon_amapola', name: 'Budín Limón y Amapola (Entero x5)', category: 'Budines Enteros', unit: 'unidades', minStock: 0 },

    // Budines XL Individuales (MELI)
    { id: 'base_budin_xl_marmolado', name: 'Budín XL Marmolado', category: 'Budines XL', unit: 'unidades', minStock: 0 },
    { id: 'base_budin_xl_limon_amapola', name: 'Budín XL Limón y Amapola', category: 'Budines XL', unit: 'unidades', minStock: 0 }
  ];

  // Catálogo oficial de Catering (36 productos únicos)
  const productsCatering = [
    { id: 'pc_22642', code: '22642', name: 'Alfajor Cookie Food (Termosellado)', sector: 'catering', recipe: [{ baseId: 'base_alfajor_cookie', qty: 1 }] },
    { id: 'pc_22459', code: '22459', name: 'Cookies de cacao, mascabo y nuez', sector: 'catering', recipe: [{ baseId: 'base_cookie_cacao', qty: 1 }] },

    { id: 'pc_11040', code: '11040', name: 'CUADRADITO BROWNIE 01', sector: 'catering', recipe: [{ baseId: 'base_brownie', qty: 1 }] },
    { id: 'pc_22591', code: '22591', name: 'CUADRADITO BROWNIE 01 TERMOSELLADO (MELI)', sector: 'catering', recipe: [{ baseId: 'base_brownie', qty: 1 }] },

    { id: 'pc_12611', code: '12611', name: 'CUADRADITO DE PASTA FROLA', sector: 'catering', recipe: [{ baseId: 'base_pastafrola', qty: 1 }] },
    { id: 'pc_22599', code: '22599', name: 'CUADRADITO DE PASTA FROLA TERMOSELLADO (MELI)', sector: 'catering', recipe: [{ baseId: 'base_pastafrola', qty: 1 }] },

    { id: 'pc_13500', code: '13500', name: 'CUADRADITO DE RICOTA Y D.LECHE', sector: 'catering', recipe: [{ baseId: 'base_ricota_ddl', qty: 1 }] },
    { id: 'pc_22592', code: '22592', name: 'CUADRADITO DE RICOTA Y D.LECHE TERMOSELLADO (MELI)', sector: 'catering', recipe: [{ baseId: 'base_ricota_ddl', qty: 1 }] },

    { id: 'pc_12699', code: '12699', name: 'CUADRADITO DE BATATA', sector: 'catering', recipe: [{ baseId: 'base_batata', qty: 1 }] },
    { id: 'pc_22407', code: '22407', name: 'CUADRADITO DE BATATA ENVUELTO', sector: 'catering', recipe: [{ baseId: 'base_batata', qty: 1 }] },
    { id: 'pc_22594', code: '22594', name: 'CUADRADITO DE BATATA ENVUELTO TERMOSELLADO (MELI)', sector: 'catering', recipe: [{ baseId: 'base_batata', qty: 1 }] },

    { id: 'pc_12612', code: '12612', name: 'CUADRADITO DE DULCE DE LECHE', sector: 'catering', recipe: [{ baseId: 'base_ddl', qty: 1 }] },
    { id: 'pc_22408', code: '22408', name: 'CUADRADITO DE DULCE DE LECHE ENVUELTO', sector: 'catering', recipe: [{ baseId: 'base_ddl', qty: 1 }] },
    { id: 'pc_22593', code: '22593', name: 'CUADRADITO DE DULCE DE LECHE TERMOSELLADO (MELI)', sector: 'catering', recipe: [{ baseId: 'base_ddl', qty: 1 }] },

    { id: 'pc_21929', code: '21929', name: 'CUADRADITO DULCE DE LECHE Y COCO', sector: 'catering', recipe: [{ baseId: 'base_ddl_coco', qty: 1 }] },
    { id: 'pc_22413', code: '22413', name: 'CUADRADITO DULCE DE LECHE Y COCO ENVUELTO', sector: 'catering', recipe: [{ baseId: 'base_ddl_coco', qty: 1 }] },
    { id: 'pc_22601', code: '22601', name: 'CUADRADITO DULCE DE LECHE Y COCO TERMOSELLADO (MELI)', sector: 'catering', recipe: [{ baseId: 'base_ddl_coco', qty: 1 }] },

    { id: 'pc_12614', code: '12614', name: 'CUADRADITO DE MANZANA', sector: 'catering', recipe: [{ baseId: 'base_manzana', qty: 1 }] },
    { id: 'pc_22432', code: '22432', name: 'CUADRADITO DE MANZANA ENVUELTO', sector: 'catering', recipe: [{ baseId: 'base_manzana', qty: 1 }] },
    { id: 'pc_22598', code: '22598', name: 'CUADRADITO DE MANZANA TERMOSELLADO (MELI)', sector: 'catering', recipe: [{ baseId: 'base_manzana', qty: 1 }] },

    { id: 'pc_12475', code: '12475', name: 'CUADRADITO PIE DE MANZANA CON TAPA', sector: 'catering', recipe: [{ baseId: 'base_pie_manzana', qty: 1 }] },
    { id: 'pc_22600', code: '22600', name: 'CUADRADITO PIE DE MANZANA CON TAPA TERMOSELLADO (MELI)', sector: 'catering', recipe: [{ baseId: 'base_pie_manzana', qty: 1 }] },

    { id: 'pc_22240', code: '22240', name: 'CARROT CAKE', sector: 'catering', recipe: [{ baseId: 'base_carrot_cake', qty: 1 }] },
    { id: 'pc_22411', code: '22411', name: 'CARROT CAKE ENVUELTO', sector: 'catering', recipe: [{ baseId: 'base_carrot_cake', qty: 1 }] },
    { id: 'pc_22596', code: '22596', name: 'CARROT CAKE TERMOSELLADO (MELI)', sector: 'catering', recipe: [{ baseId: 'base_carrot_cake', qty: 1 }] },

    { id: 'pc_22454', code: '22454', name: 'CUADRADITO CHOCOTORTA', sector: 'catering', recipe: [{ baseId: 'base_chocotorta', qty: 1 }] },
    { id: 'pc_22465', code: '22465', name: 'CUADRADITO CHOCOTORTA ENVUELTO', sector: 'catering', recipe: [{ baseId: 'base_chocotorta', qty: 1 }] },

    { id: 'pc_22651', code: '22651', name: 'CHEESE CAKE DE LIMON', sector: 'catering', recipe: [{ baseId: 'base_cheesecake_limon', qty: 1 }] },
    { id: 'pc_22654', code: '22654', name: 'CHEESE CAKE DE LIMON ENVUELTO', sector: 'catering', recipe: [{ baseId: 'base_cheesecake_limon', qty: 1 }] },

    { id: 'pc_21935', code: '21935', name: 'BUDIN MARMOLADO X 5 RACIONES (1 BUDIN ENTERO)', sector: 'catering', recipe: [{ baseId: 'base_budin_marmolado', qty: 1 }] },
    { id: 'pc_21951', code: '21951', name: 'BUDIN DE CHOCOLATE CON CORAZON DE DDL X 5 RACIONES (1 BUDIN ENTERO)', sector: 'catering', recipe: [{ baseId: 'base_budin_choc_ddl', qty: 1 }] },
    { id: 'pc_21934', code: '21934', name: 'BUDIN DE BANANA CON CHOCOLATE Y RELLENO DE DDLÿ X 5 RACIONES (1 BUDIN ENTERO)', sector: 'catering', recipe: [{ baseId: 'base_budin_banana_ddl', qty: 1 }] },
    { id: 'pc_11951', code: '11951', name: 'BUDIN DE COCO X 5 RACIONES (1 BUDIN ENTERO)', sector: 'catering', recipe: [{ baseId: 'base_budin_coco', qty: 1 }] },
    { id: 'pc_11937', code: '11937', name: 'BUDIN DE LIMON X 5 RACIONES (1 BUDIN ENTERO)', sector: 'catering', recipe: [{ baseId: 'base_budin_limon', qty: 1 }] },
    { id: 'pc_22114', code: '22114', name: 'BUDIN DE LIMóN Y AMAPOLA X 5 RAC (1 BUDIN ENTERO)', sector: 'catering', recipe: [{ baseId: 'base_budin_limon_amapola', qty: 1 }] },

    { id: 'pc_22605', code: '22605', name: 'BUDIN XL MARMOLADO TERMOSELLADO (MELI)', sector: 'catering', recipe: [{ baseId: 'base_budin_xl_marmolado', qty: 1 }] },
    { id: 'pc_22604', code: '22604', name: 'BUDIN XL LIMON Y AMAPOLA TERMOSELLADO (MELI)', sector: 'catering', recipe: [{ baseId: 'base_budin_xl_limon_amapola', qty: 1 }] }
  ];

  // Pendiente de cargar lista oficial de Salida (cuando el usuario la comparta)
  const productsSalida = [];

  const dailyRecords = {};

  return {
    pastryBases,
    productsCatering,
    productsSalida,
    products: [...productsCatering, ...productsSalida],
    dailyRecords,
    settings: {
      supervisorPin: '1234',
      plantName: 'Stock de Pastelería',
      defaultOperator: ''
    }
  };
}

class PastryStore {
  constructor() {
    this.listeners = [];
    this.data = this.loadInitial();
  }

  loadInitial() {
    const saved = window.storageAdapter.loadLocal();
    if (saved && Array.isArray(saved.pastryBases)) {
      this.ensureStructure(saved);
      return saved;
    }
    const fresh = buildInitialData();
    window.storageAdapter.saveLocal(fresh);
    return fresh;
  }

  ensureStructure(obj) {
    if (!Array.isArray(obj.pastryBases)) obj.pastryBases = [];
    if (!Array.isArray(obj.productsCatering)) obj.productsCatering = [];
    if (!Array.isArray(obj.productsSalida)) obj.productsSalida = [];
    obj.products = [...obj.productsCatering, ...obj.productsSalida];
    if (!obj.dailyRecords || typeof obj.dailyRecords !== 'object') obj.dailyRecords = {};
    if (!obj.settings || typeof obj.settings !== 'object') {
      obj.settings = { supervisorPin: '1234', plantName: 'Planta Pastelería', defaultOperator: '' };
    }
    if (!obj.settings.supervisorPin) obj.settings.supervisorPin = '1234';
  }

  async initCloudSync() {
    return window.storageAdapter.initCloud(
      (event) => this.handleRemoteSync(event),
      () => this.data
    );
  }

  handleRemoteSync(event) {
    if (!event || !event.payload) return;

    if (event.type === 'catalog') {
      const remote = event.payload;
      if (Array.isArray(remote.pastryBases)) this.data.pastryBases = remote.pastryBases;
      if (Array.isArray(remote.productsCatering)) this.data.productsCatering = remote.productsCatering;
      if (Array.isArray(remote.productsSalida)) this.data.productsSalida = remote.productsSalida;
      if (remote.settings) this.data.settings = { ...this.data.settings, ...remote.settings };
      this.data.products = [...this.data.productsCatering, ...this.data.productsSalida];
      window.storageAdapter.saveLocal(this.data);
      this.notify();
    } else if (event.type === 'days') {
      this.data.dailyRecords = { ...this.data.dailyRecords, ...event.payload };
      window.storageAdapter.saveLocal(this.data);
      this.notify();
    }
  }

  subscribe(listener) {
    this.listeners.push(listener);
  }

  notify() {
    this.listeners.forEach(fn => {
      try {
        fn(this.data);
      } catch (e) {
        console.error('Error en listener de Store:', e);
      }
    });
  }

  persistCatalog() {
    this.data.products = [...this.data.productsCatering, ...this.data.productsSalida];
    window.storageAdapter.saveLocal(this.data);
    window.storageAdapter.saveCatalogToCloud(this.data);
    this.notify();
  }

  persistDay(dateKey) {
    const rec = this.ensureDayRecord(dateKey);
    window.storageAdapter.saveLocal(this.data);
    window.storageAdapter.saveDayToCloud(dateKey, rec);
    this.notify();
  }

  generateId(prefix = 'id') {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  }

  roundQty(val) {
    if (val === null || val === undefined || val === '' || isNaN(val)) return 0;
    return Math.round((parseFloat(val) + Number.EPSILON) * 100) / 100;
  }

  normalizeSector(sector) {
    return String(sector || '').toLowerCase() === 'salida' ? 'salida' : 'catering';
  }

  /* ====================================================
     SETTINGS & PIN SUPERVISOR
  ==================================================== */
  getSettings() {
    return { ...this.data.settings };
  }

  verifySupervisorPin(pin) {
    return String(pin || '').trim() === String(this.data.settings.supervisorPin || '1234').trim();
  }

  updateSettings(partial) {
    this.data.settings = { ...this.data.settings, ...partial };
    this.persistCatalog();
  }

  /* ====================================================
     POSTRES BASE (STOCK EN PLANTA)
  ==================================================== */
  getPastryBases() {
    return [...this.data.pastryBases];
  }

  getPastryBaseById(id) {
    return this.data.pastryBases.find(b => b.id === id) || null;
  }

  addPastryBase({ name, category = 'Tartas', unit = 'porciones', minStock = 0 }) {
    const cleanName = (name || '').trim();
    if (!cleanName) throw new Error('El nombre del postre base no puede estar vacío.');
    const exists = this.data.pastryBases.some(b => b.name.toLowerCase() === cleanName.toLowerCase());
    if (exists) throw new Error(`Ya existe un postre base llamado "${cleanName}".`);

    const item = {
      id: this.generateId('base'),
      name: cleanName,
      category: (category || 'General').trim(),
      unit: (unit || 'porciones').trim(),
      minStock: Math.max(0, this.roundQty(minStock))
    };
    this.data.pastryBases.push(item);
    this.persistCatalog();
    return item;
  }

  updatePastryBase(id, { name, category, unit, minStock }) {
    const item = this.getPastryBaseById(id);
    if (!item) throw new Error('Postre base no encontrado.');

    if (name !== undefined) {
      const cleanName = (name || '').trim();
      if (!cleanName) throw new Error('El nombre no puede estar vacío.');
      const dup = this.data.pastryBases.some(b => b.id !== id && b.name.toLowerCase() === cleanName.toLowerCase());
      if (dup) throw new Error(`Ya existe otro postre base llamado "${cleanName}".`);
      item.name = cleanName;
    }
    if (category !== undefined) item.category = (category || 'General').trim();
    if (unit !== undefined) item.unit = (unit || 'porciones').trim();
    if (minStock !== undefined) item.minStock = Math.max(0, this.roundQty(minStock));

    this.persistCatalog();
    return item;
  }

  getProductsUsingBase(baseId) {
    return this.data.products.filter(p => p.recipe && p.recipe.some(r => r.baseId === baseId && r.qty > 0));
  }

  deletePastryBase(id) {
    const idx = this.data.pastryBases.findIndex(b => b.id === id);
    if (idx === -1) throw new Error('Postre base no encontrado.');
    const used = this.getProductsUsingBase(id);
    if (used.length > 0) {
      throw new Error(`No se puede eliminar porque está asociado a ${used.length} producto(s): ${used.slice(0, 3).map(u => u.name).join(', ')}.`);
    }
    this.data.pastryBases.splice(idx, 1);
    this.persistCatalog();
    return true;
  }

  /* ====================================================
     CATÁLOGO DE PRODUCTOS (CATERING / SALIDA)
  ==================================================== */
  getCateringProducts() {
    return [...this.data.productsCatering];
  }

  getSalidaProducts() {
    return [...this.data.productsSalida];
  }

  getProductsBySector(sector) {
    return this.normalizeSector(sector) === 'salida' ? this.getSalidaProducts() : this.getCateringProducts();
  }

  getProducts() {
    return [...this.data.products];
  }

  getProductById(id) {
    return this.data.productsCatering.find(p => p.id === id) ||
           this.data.productsSalida.find(p => p.id === id) ||
           null;
  }

  sanitizeRecipe(recipe) {
    if (!Array.isArray(recipe)) return [];
    const valid = [];
    recipe.forEach(item => {
      const qty = this.roundQty(item.qty);
      if (item.baseId && qty > 0 && this.data.pastryBases.some(b => b.id === item.baseId)) {
        valid.push({ baseId: item.baseId, qty });
      }
    });
    return valid;
  }

  addProduct({ name, code = '', sector = 'catering', recipe = [] }) {
    const cleanName = (name || '').trim();
    if (!cleanName) throw new Error('El nombre del producto no puede estar vacío.');
    const normSec = this.normalizeSector(sector);
    const list = normSec === 'salida' ? this.data.productsSalida : this.data.productsCatering;
    if (list.some(p => p.name.toLowerCase() === cleanName.toLowerCase())) {
      throw new Error(`Ya existe "${cleanName}" en el sector ${normSec.toUpperCase()}.`);
    }

    const prod = {
      id: this.generateId(normSec === 'salida' ? 'ps' : 'pc'),
      code: String(code || '').trim(),
      name: cleanName,
      sector: normSec,
      recipe: this.sanitizeRecipe(recipe)
    };
    list.push(prod);
    this.persistCatalog();
    return prod;
  }

  updateProduct(id, { name, code, sector, recipe }) {
    const prod = this.getProductById(id);
    if (!prod) throw new Error('Producto no encontrado.');

    if (name !== undefined) {
      const cleanName = (name || '').trim();
      if (!cleanName) throw new Error('El nombre no puede estar vacío.');
      prod.name = cleanName;
    }
    if (code !== undefined) prod.code = String(code || '').trim();
    if (recipe !== undefined) prod.recipe = this.sanitizeRecipe(recipe);

    if (sector !== undefined) {
      const targetSec = this.normalizeSector(sector);
      if (prod.sector !== targetSec) {
        this.data.productsCatering = this.data.productsCatering.filter(p => p.id !== id);
        this.data.productsSalida = this.data.productsSalida.filter(p => p.id !== id);
        prod.sector = targetSec;
        if (targetSec === 'salida') this.data.productsSalida.push(prod);
        else this.data.productsCatering.push(prod);
      }
    }

    this.persistCatalog();
    return prod;
  }

  deleteProduct(id) {
    const prod = this.getProductById(id);
    if (!prod) throw new Error('Producto no encontrado.');
    this.data.productsCatering = this.data.productsCatering.filter(p => p.id !== id);
    this.data.productsSalida = this.data.productsSalida.filter(p => p.id !== id);

    // Limpiar también de días abiertos futuros/actuales
    Object.keys(this.data.dailyRecords).forEach(dk => {
      const rec = this.data.dailyRecords[dk];
      if (rec && Array.isArray(rec.demand)) {
        const before = rec.demand.length;
        rec.demand = rec.demand.filter(d => d.productId !== id);
        if (rec.demand.length !== before) {
          window.storageAdapter.saveDayToCloud(dk, rec);
        }
      }
    });

    this.persistCatalog();
    return true;
  }

  /* ====================================================
     LIBRO DIARIO POR FECHA (STOCK + DEMANDA)
  ==================================================== */
  ensureDayRecord(dateKey) {
    if (!this.data.dailyRecords[dateKey]) {
      this.data.dailyRecords[dateKey] = {
        date: dateKey,
        status: 'abierto',
        closedAt: null,
        closedBy: '',
        stockEntries: {},
        demand: []
      };
    }
    const rec = this.data.dailyRecords[dateKey];
    if (!rec.stockEntries) rec.stockEntries = {};
    if (!Array.isArray(rec.demand)) rec.demand = [];
    return rec;
  }

  getDayRecord(dateKey) {
    return this.data.dailyRecords[dateKey] || {
      date: dateKey,
      status: 'abierto',
      closedAt: null,
      closedBy: '',
      stockEntries: {},
      demand: []
    };
  }

  getAllRecordedDateKeys() {
    return Object.keys(this.data.dailyRecords)
      .filter(dk => {
        const r = this.data.dailyRecords[dk];
        if (!r) return false;
        const hasStock = r.stockEntries && Object.keys(r.stockEntries).length > 0;
        const hasDemand = Array.isArray(r.demand) && r.demand.length > 0;
        return hasStock || hasDemand || r.status === 'cerrado';
      })
      .sort();
  }

  /**
   * Guarda o actualiza la carga de stock de un postre base en una fecha
   */
  setStockEntry(dateKey, baseId, partial) {
    const rec = this.ensureDayRecord(dateKey);
    const prev = rec.stockEntries[baseId] || {
      openingStock: null,
      producedQty: 0,
      closingStock: null,
      updatedBy: '',
      updatedAt: null,
      note: ''
    };

    const next = { ...prev };
    if (partial.openingStock !== undefined) {
      next.openingStock = partial.openingStock === null || partial.openingStock === ''
        ? null
        : Math.max(0, this.roundQty(partial.openingStock));
    }
    if (partial.producedQty !== undefined) {
      next.producedQty = Math.max(0, this.roundQty(partial.producedQty));
    }
    if (partial.closingStock !== undefined) {
      next.closingStock = partial.closingStock === null || partial.closingStock === ''
        ? null
        : Math.max(0, this.roundQty(partial.closingStock));
    }
    if (partial.note !== undefined) {
      next.note = String(partial.note || '').trim();
    }
    if (partial.updatedBy !== undefined) {
      next.updatedBy = String(partial.updatedBy || '').trim();
    }
    next.updatedAt = new Date().toISOString();

    rec.stockEntries[baseId] = next;
    this.persistDay(dateKey);
    return next;
  }

  /**
   * Confirma en masa el arrastre del día anterior como stock inicial de hoy
   */
  confirmAllCarryover(dateKey, carryoverByBaseId, operatorName = '') {
    const rec = this.ensureDayRecord(dateKey);
    const now = new Date().toISOString();
    let count = 0;

    Object.entries(carryoverByBaseId).forEach(([baseId, amount]) => {
      const existing = rec.stockEntries[baseId];
      if (!existing || existing.openingStock === null || existing.openingStock === undefined) {
        rec.stockEntries[baseId] = {
          openingStock: Math.max(0, this.roundQty(amount)),
          producedQty: existing?.producedQty || 0,
          closingStock: existing?.closingStock ?? null,
          updatedBy: operatorName || 'Confirmado arrastre',
          updatedAt: now,
          note: existing?.note || ''
        };
        count++;
      }
    });

    if (count > 0) this.persistDay(dateKey);
    return count;
  }

  /**
   * Registra el cierre del día guardando el stock final físico que pasará como "Quedó Ayer"
   */
  closeDay(dateKey, closingValuesMap, operatorName = '') {
    const rec = this.ensureDayRecord(dateKey);
    const now = new Date().toISOString();

    Object.entries(closingValuesMap).forEach(([baseId, closingVal]) => {
      const prev = rec.stockEntries[baseId] || {
        openingStock: null,
        producedQty: 0,
        closingStock: null,
        updatedBy: '',
        updatedAt: now,
        note: ''
      };
      rec.stockEntries[baseId] = {
        ...prev,
        closingStock: Math.max(0, this.roundQty(closingVal)),
        updatedBy: operatorName || prev.updatedBy || 'Cierre de turno',
        updatedAt: now
      };
    });

    rec.status = 'cerrado';
    rec.closedAt = now;
    rec.closedBy = operatorName || 'Personal Pastelería';
    this.persistDay(dateKey);
    return rec;
  }

  reopenDay(dateKey) {
    const rec = this.ensureDayRecord(dateKey);
    rec.status = 'abierto';
    rec.closedAt = null;
    this.persistDay(dateKey);
    return rec;
  }

  /* ====================================================
     DEMANDA / PRODUCCIÓN DEL SISTEMA DE LA EMPRESA
  ==================================================== */
  addDemandToDay(dateKey, productId, qty, sector = 'catering', mode = 'sum') {
    const prod = this.getProductById(productId);
    if (!prod) throw new Error('Producto inexistente en el catálogo.');
    const quantity = parseInt(qty, 10);
    if (isNaN(quantity) || quantity <= 0) throw new Error('La cantidad debe ser mayor a 0.');

    const rec = this.ensureDayRecord(dateKey);
    const normSec = this.normalizeSector(sector);
    const secField = normSec === 'salida' ? 'qtySalida' : 'qtyCatering';

    const existing = rec.demand.find(i => i.productId === productId);
    if (existing) {
      if (mode === 'replace') existing[secField] = quantity;
      else existing[secField] = (existing[secField] || 0) + quantity;
      existing.qty = (existing.qtyCatering || 0) + (existing.qtySalida || 0);
    } else {
      rec.demand.push({
        productId,
        qtyCatering: normSec === 'catering' ? quantity : 0,
        qtySalida: normSec === 'salida' ? quantity : 0,
        qty: quantity
      });
    }

    this.persistDay(dateKey);
    return true;
  }

  bulkImportDemand(dateKey, items, sector = 'catering', duplicateAction = 'replace') {
    const rec = this.ensureDayRecord(dateKey);
    const normSec = this.normalizeSector(sector);
    const secField = normSec === 'salida' ? 'qtySalida' : 'qtyCatering';

    // Agrupar filas repetidas dentro del mismo pegado
    const grouped = new Map();
    items.forEach(({ productId, qty }) => {
      const q = parseInt(qty, 10);
      if (!productId || isNaN(q) || q <= 0) return;
      grouped.set(productId, (grouped.get(productId) || 0) + q);
    });

    let importedCount = 0;
    grouped.forEach((totalQty, productId) => {
      const existing = rec.demand.find(i => i.productId === productId);
      if (existing) {
        existing[secField] = duplicateAction === 'sum'
          ? (existing[secField] || 0) + totalQty
          : totalQty;
        existing.qty = (existing.qtyCatering || 0) + (existing.qtySalida || 0);
      } else {
        rec.demand.push({
          productId,
          qtyCatering: normSec === 'catering' ? totalQty : 0,
          qtySalida: normSec === 'salida' ? totalQty : 0,
          qty: totalQty
        });
      }
      importedCount++;
    });

    if (importedCount > 0) this.persistDay(dateKey);
    return importedCount;
  }

  updateDemandQty(dateKey, productId, newQty, sector = 'catering') {
    const rec = this.ensureDayRecord(dateKey);
    const item = rec.demand.find(i => i.productId === productId);
    if (!item) return;

    const normSec = this.normalizeSector(sector);
    const secField = normSec === 'salida' ? 'qtySalida' : 'qtyCatering';
    item[secField] = Math.max(0, parseInt(newQty, 10) || 0);
    item.qty = (item.qtyCatering || 0) + (item.qtySalida || 0);

    if (item.qty <= 0) {
      rec.demand = rec.demand.filter(i => i.productId !== productId);
    }
    this.persistDay(dateKey);
  }

  removeDemandFromDay(dateKey, productId) {
    const rec = this.ensureDayRecord(dateKey);
    rec.demand = rec.demand.filter(i => i.productId !== productId);
    this.persistDay(dateKey);
  }

  clearDayDemand(dateKey) {
    const rec = this.ensureDayRecord(dateKey);
    rec.demand = [];
    this.persistDay(dateKey);
  }

  /* ====================================================
     RESPALDO JSON Y LIMPIEZA
  ==================================================== */
  exportJSON() {
    return JSON.stringify(this.data, null, 2);
  }

  importJSON(jsonStr) {
    try {
      const parsed = JSON.parse(jsonStr);
      if (!Array.isArray(parsed.pastryBases) || !parsed.dailyRecords) {
        throw new Error('El archivo no tiene el formato de respaldo de Stock de Pastelería.');
      }
      this.ensureStructure(parsed);
      this.data = parsed;
      window.storageAdapter.saveLocal(this.data);
      if (window.storageAdapter.mode === 'cloud') {
        window.storageAdapter.pushFullStateToCloud(this.data);
      }
      this.notify();
      return { success: true };
    } catch (e) {
      return { success: false, error: e.message };
    }
  }

  resetToDefaults() {
    this.data = buildInitialData();
    window.storageAdapter.saveLocal(this.data);
    if (window.storageAdapter.mode === 'cloud') {
      window.storageAdapter.pushFullStateToCloud(this.data);
    }
    this.notify();
  }

  clearAllDailyRecords() {
    this.data.dailyRecords = {};
    window.storageAdapter.saveLocal(this.data);
    this.notify();
  }
}

window.pastryStore = new PastryStore();
