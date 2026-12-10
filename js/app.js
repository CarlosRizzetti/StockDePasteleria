/**
 * app.js - Controlador principal de Stock de Pastelería
 * Conecta Tablero Diario (Personal + Supervisor), Vista Semanal, Historial de Desvíos,
 * Catálogo, PIN de Supervisor, Pegado Inteligente desde Sistema/Excel y Sincronización Firebase.
 */

document.addEventListener('DOMContentLoaded', () => {
  App.init();
});

const App = {
  state: {
    currentView: 'diario', // 'diario' | 'semana' | 'historial' | 'admin'
    selectedDate: window.DateUtils.getTodayKey(),
    weekReferenceDate: window.DateUtils.getTodayKey(),
    isSupervisor: false,
    pendingSupervisorAction: null,

    // Filtros
    dailyFilter: 'todos', // 'todos' | 'producir' | 'pendientes' | 'desvio'
    dailySearch: '',
    weekDayFilter: 'todos',
    adminSectorFilter: 'todos',
    adminSearch: '',

    // Estado de modales
    pastingToDateKey: null,
    parsedPasteRows: [],
    addingDemandToDateKey: null,
    selectedProductToAdd: null,

    // Impresión selectiva semanal
    printSelectedDays: {}, // { [dateKey]: boolean }
    printWeeklySummary: true
  },

  init() {
    this.cacheDom();
    this.loadSavedOperator();
    this.initDefaultPrintSelection();
    this.bindEvents();

    // Suscribirse a cambios del store y del adaptador en la nube
    window.pastryStore.subscribe(() => {
      this.render();
    });

    window.storageAdapter.subscribeStatus((status) => {
      this.updateSyncBadge(status);
    });

    // Conectar Firebase Firestore si hay credenciales guardadas
    window.pastryStore.initCloudSync();

    this.updateSupervisorUI();
    this.render();
  },

  cacheDom() {
    // Header & Nav
    this.headerPlantTitle = document.getElementById('headerPlantTitle');
    this.navButtons = document.querySelectorAll('.nav-tab-btn');
    this.navAdminLockIcon = document.getElementById('navAdminLockIcon');
    this.syncStatusPill = document.getElementById('syncStatusPill');
    this.syncStatusText = document.getElementById('syncStatusText');
    this.btnToggleSupervisor = document.getElementById('btnToggleSupervisor');
    this.supervisorBtnIcon = document.getElementById('supervisorBtnIcon');
    this.supervisorBtnText = document.getElementById('supervisorBtnText');
    this.btnOpenSettingsModal = document.getElementById('btnOpenSettingsModal');
    this.supervisorBanner = document.getElementById('supervisorBanner');
    this.btnLockSupervisorFromBanner = document.getElementById('btnLockSupervisorFromBanner');

    // Views
    this.views = {
      diario: document.getElementById('viewDiario'),
      semana: document.getElementById('viewSemana'),
      historial: document.getElementById('viewHistorial'),
      admin: document.getElementById('viewAdmin')
    };

    // Print headers
    this.printTitleHeading = document.getElementById('printTitleHeading');
    this.printSubtitleHeading = document.getElementById('printSubtitleHeading');
    this.printDateStamp = document.getElementById('printDateStamp');

    // Vista Diario
    this.btnPrevDate = document.getElementById('btnPrevDate');
    this.btnTodayDate = document.getElementById('btnTodayDate');
    this.btnNextDate = document.getElementById('btnNextDate');
    this.selectedDateInput = document.getElementById('selectedDateInput');
    this.dailyLongDateTitle = document.getElementById('dailyLongDateTitle');
    this.dailyStatusBadge = document.getElementById('dailyStatusBadge');
    this.dailyLastUpdatedText = document.getElementById('dailyLastUpdatedText');
    this.operatorNameInput = document.getElementById('operatorNameInput');

    this.kpiToProduceCard = document.getElementById('kpiToProduceCard');
    this.kpiToProduceVal = document.getElementById('kpiToProduceVal');
    this.kpiToProduceSub = document.getElementById('kpiToProduceSub');
    this.kpiRequiredVal = document.getElementById('kpiRequiredVal');
    this.kpiRequiredSub = document.getElementById('kpiRequiredSub');
    this.kpiAvailableVal = document.getElementById('kpiAvailableVal');
    this.kpiCountedVal = document.getElementById('kpiCountedVal');
    this.kpiDeviationsCard = document.getElementById('kpiDeviationsCard');
    this.kpiDeviationsVal = document.getElementById('kpiDeviationsVal');

    this.btnConfirmAllCarryover = document.getElementById('btnConfirmAllCarryover');
    this.btnOpenCloseDayModal = document.getElementById('btnOpenCloseDayModal');
    this.btnReopenDay = document.getElementById('btnReopenDay');
    this.btnPrintDaily = document.getElementById('btnPrintDaily');
    this.btnDailyPastePlanilla = document.getElementById('btnDailyPastePlanilla');
    this.btnDailyAddProduct = document.getElementById('btnDailyAddProduct');

    this.dailyBaseSearchInput = document.getElementById('dailyBaseSearchInput');
    this.dailyBaseFilterChips = document.getElementById('dailyBaseFilterChips');
    this.dailyBoardTableBody = document.getElementById('dailyBoardTableBody');

    this.dailyDemandCountTag = document.getElementById('dailyDemandCountTag');
    this.btnPasteCateringQuick = document.getElementById('btnPasteCateringQuick');
    this.btnPasteSalidaQuick = document.getElementById('btnPasteSalidaQuick');
    this.btnClearDailyDemand = document.getElementById('btnClearDailyDemand');
    this.dailyDemandTableWrapper = document.getElementById('dailyDemandTableWrapper');

    // Vista Semana
    this.btnPrevWeek = document.getElementById('btnPrevWeek');
    this.btnCurrentWeek = document.getElementById('btnCurrentWeek');
    this.btnNextWeek = document.getElementById('btnNextWeek');
    this.weekRangeTitle = document.getElementById('weekRangeTitle');
    this.btnSelectAllPrint = document.getElementById('btnSelectAllPrint');
    this.btnSelectTodaySummaryPrint = document.getElementById('btnSelectTodaySummaryPrint');
    this.btnUnselectAllPrint = document.getElementById('btnUnselectAllPrint');
    this.btnPrintWeeklySelected = document.getElementById('btnPrintWeeklySelected');
    this.printSelectedCount = document.getElementById('printSelectedCount');
    this.weekDayFilterTabs = document.getElementById('weekDayFilterTabs');
    this.weekDaysContainer = document.getElementById('weekDaysContainer');
    this.weeklySummarySection = document.getElementById('weeklySummarySection');
    this.printWeeklySummaryCheckbox = document.getElementById('printWeeklySummaryCheckbox');
    this.weeklySummaryTableBody = document.getElementById('weeklySummaryTableBody');

    // Vista Historial
    this.historyDaysTableBody = document.getElementById('historyDaysTableBody');
    this.historyDeviationsTableBody = document.getElementById('historyDeviationsTableBody');

    // Vista Admin
    this.btnBackToDaily = document.getElementById('btnBackToDaily');
    this.btnOpenNewProductModal = document.getElementById('btnOpenNewProductModal');
    this.btnOpenNewBaseModal = document.getElementById('btnOpenNewBaseModal');
    this.adminProductSearchInput = document.getElementById('adminProductSearchInput');
    this.adminSectorFilter = document.getElementById('adminSectorFilter');
    this.adminProductsTableBody = document.getElementById('adminProductsTableBody');
    this.adminBasesTableBody = document.getElementById('adminBasesTableBody');

    // Modales
    this.modalPin = document.getElementById('modalPin');
    this.pinForm = document.getElementById('pinForm');
    this.pinInput = document.getElementById('pinInput');
    this.pinErrorMsg = document.getElementById('pinErrorMsg');

    this.modalPasteExcel = document.getElementById('modalPasteExcel');
    this.modalPasteExcelTitle = document.getElementById('modalPasteExcelTitle');
    this.pasteSectorToggle = document.getElementById('pasteSectorToggle');
    this.pasteSectorHint = document.getElementById('pasteSectorHint');
    this.pasteColOrderSelect = document.getElementById('pasteColOrderSelect');
    this.pasteDuplicateActionSelect = document.getElementById('pasteDuplicateActionSelect');
    this.pasteExcelTextarea = document.getElementById('pasteExcelTextarea');
    this.btnClearPasteText = document.getElementById('btnClearPasteText');
    this.pasteSummaryBar = document.getElementById('pasteSummaryBar');
    this.pasteMatchedCount = document.getElementById('pasteMatchedCount');
    this.pasteUnmatchedBadge = document.getElementById('pasteUnmatchedBadge');
    this.pasteUnmatchedCount = document.getElementById('pasteUnmatchedCount');
    this.pastePreviewContainer = document.getElementById('pastePreviewContainer');
    this.pastePreviewTableBody = document.getElementById('pastePreviewTableBody');
    this.btnConfirmImportPaste = document.getElementById('btnConfirmImportPaste');
    this.btnConfirmImportPasteText = document.getElementById('btnConfirmImportPasteText');

    this.modalAddDemand = document.getElementById('modalAddDemand');
    this.modalAddDemandTitle = document.getElementById('modalAddDemandTitle');
    this.addDemandSectorToggle = document.getElementById('addDemandSectorToggle');
    this.addDemandSearchInput = document.getElementById('addDemandSearchInput');
    this.addDemandSearchResults = document.getElementById('addDemandSearchResults');
    this.addDemandSelectedBox = document.getElementById('addDemandSelectedBox');
    this.addDemandSelectedName = document.getElementById('addDemandSelectedName');
    this.addDemandSelectedRecipe = document.getElementById('addDemandSelectedRecipe');
    this.addDemandQtyInput = document.getElementById('addDemandQtyInput');
    this.btnConfirmAddDemand = document.getElementById('btnConfirmAddDemand');

    this.modalCloseDay = document.getElementById('modalCloseDay');
    this.modalCloseDayTitle = document.getElementById('modalCloseDayTitle');
    this.closeDayForm = document.getElementById('closeDayForm');
    this.closeDayOperatorInput = document.getElementById('closeDayOperatorInput');
    this.closeDayTableBody = document.getElementById('closeDayTableBody');

    this.modalStockNote = document.getElementById('modalStockNote');
    this.modalStockNoteTitle = document.getElementById('modalStockNoteTitle');
    this.stockNoteForm = document.getElementById('stockNoteForm');
    this.stockNoteBaseId = document.getElementById('stockNoteBaseId');
    this.stockNoteTextarea = document.getElementById('stockNoteTextarea');

    this.modalBreakdown = document.getElementById('modalBreakdown');
    this.modalBreakdownTitle = document.getElementById('modalBreakdownTitle');
    this.modalBreakdownSubtitle = document.getElementById('modalBreakdownSubtitle');
    this.modalBreakdownList = document.getElementById('modalBreakdownList');

    this.modalProductForm = document.getElementById('modalProductForm');
    this.modalProductFormTitle = document.getElementById('modalProductFormTitle');
    this.productForm = document.getElementById('productForm');
    this.productFormId = document.getElementById('productFormId');
    this.productFormCode = document.getElementById('productFormCode');
    this.productFormSector = document.getElementById('productFormSector');
    this.productFormName = document.getElementById('productFormName');
    this.btnAddRecipeRow = document.getElementById('btnAddRecipeRow');
    this.recipeRowsContainer = document.getElementById('recipeRowsContainer');

    this.modalBaseForm = document.getElementById('modalBaseForm');
    this.modalBaseFormTitle = document.getElementById('modalBaseFormTitle');
    this.baseForm = document.getElementById('baseForm');
    this.baseFormId = document.getElementById('baseFormId');
    this.baseFormName = document.getElementById('baseFormName');
    this.baseFormCategory = document.getElementById('baseFormCategory');
    this.baseFormUnit = document.getElementById('baseFormUnit');
    this.baseFormMinStock = document.getElementById('baseFormMinStock');

    this.modalSettings = document.getElementById('modalSettings');
    this.settingsCloudStatusBadge = document.getElementById('settingsCloudStatusBadge');
    this.firebaseConfigTextarea = document.getElementById('firebaseConfigTextarea');
    this.btnConnectFirebase = document.getElementById('btnConnectFirebase');
    this.btnDisconnectFirebase = document.getElementById('btnDisconnectFirebase');
    this.btnPushLocalToCloud = document.getElementById('btnPushLocalToCloud');
    this.settingsPlantName = document.getElementById('settingsPlantName');
    this.settingsNewPin = document.getElementById('settingsNewPin');
    this.btnSaveGeneralSettings = document.getElementById('btnSaveGeneralSettings');
    this.btnExportJSON = document.getElementById('btnExportJSON');
    this.importJSONInput = document.getElementById('importJSONInput');
    this.btnClearHistoryRecords = document.getElementById('btnClearHistoryRecords');
    this.btnResetDemoData = document.getElementById('btnResetDemoData');

    this.toastContainer = document.getElementById('toastContainer');
  },

  loadSavedOperator() {
    const saved = localStorage.getItem('pasteleria_operator_name_v1') || '';
    if (this.operatorNameInput) this.operatorNameInput.value = saved;
  },

  getOperatorName() {
    return (this.operatorNameInput?.value || '').trim() || 'Personal Planta';
  },

  initDefaultPrintSelection() {
    const today = window.DateUtils.getTodayKey();
    this.state.printSelectedDays = { [today]: true };
    this.state.printWeeklySummary = true;
  },

  bindEvents() {
    // Navegación
    this.navButtons.forEach(btn => {
      btn.addEventListener('click', () => {
        const target = btn.getAttribute('data-view');
        if (target === 'admin') {
          this.requireSupervisor(() => this.switchView('admin'));
        } else {
          this.switchView(target);
        }
      });
    });

    this.btnBackToDaily.addEventListener('click', () => this.switchView('diario'));

    // Modo Supervisor y Configuración
    this.btnToggleSupervisor.addEventListener('click', () => {
      if (this.state.isSupervisor) {
        this.lockSupervisor();
      } else {
        this.openPinModal();
      }
    });

    this.btnLockSupervisorFromBanner.addEventListener('click', () => this.lockSupervisor());

    this.btnOpenSettingsModal.addEventListener('click', () => {
      this.requireSupervisor(() => this.openSettingsModal());
    });

    this.syncStatusPill.addEventListener('click', () => {
      this.requireSupervisor(() => this.openSettingsModal());
    });

    // PIN Form
    this.pinForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const pin = this.pinInput.value.trim();
      if (window.pastryStore.verifySupervisorPin(pin)) {
        this.state.isSupervisor = true;
        this.pinErrorMsg.style.display = 'none';
        this.closeModal(this.modalPin);
        this.updateSupervisorUI();
        this.render();
        this.toast('Modo Supervisor desbloqueado', 'success');
        if (typeof this.state.pendingSupervisorAction === 'function') {
          const fn = this.state.pendingSupervisorAction;
          this.state.pendingSupervisorAction = null;
          fn();
        }
      } else {
        this.pinErrorMsg.style.display = 'block';
        this.pinInput.select();
      }
    });

    // Operario / Turno
    this.operatorNameInput.addEventListener('input', () => {
      localStorage.setItem('pasteleria_operator_name_v1', this.operatorNameInput.value.trim());
    });

    // Controles de fecha (Tablero Diario)
    this.btnPrevDate.addEventListener('click', () => this.setSelectedDate(window.DateUtils.addDays(this.state.selectedDate, -1)));
    this.btnTodayDate.addEventListener('click', () => this.setSelectedDate(window.DateUtils.getTodayKey()));
    this.btnNextDate.addEventListener('click', () => this.setSelectedDate(window.DateUtils.addDays(this.state.selectedDate, 1)));
    this.selectedDateInput.addEventListener('change', (e) => {
      if (e.target.value) this.setSelectedDate(e.target.value);
    });

    // Filtros Tablero Diario
    this.dailyBaseSearchInput.addEventListener('input', (e) => {
      this.state.dailySearch = e.target.value;
      this.renderDailyBoard();
    });

    this.dailyBaseFilterChips.addEventListener('click', (e) => {
      const chip = e.target.closest('.filter-chip');
      if (!chip) return;
      this.state.dailyFilter = chip.getAttribute('data-filter');
      this.dailyBaseFilterChips.querySelectorAll('.filter-chip').forEach(c => c.classList.toggle('active', c === chip));
      this.renderDailyBoard();
    });

    // Acciones Tablero Diario
    this.btnConfirmAllCarryover.addEventListener('click', () => this.handleConfirmAllCarryover());
    this.btnOpenCloseDayModal.addEventListener('click', () => this.openCloseDayModal());
    this.btnReopenDay.addEventListener('click', () => {
      window.pastryStore.reopenDay(this.state.selectedDate);
      this.toast('Día reabierto para edición', 'success');
    });
    this.btnPrintDaily.addEventListener('click', () => this.handlePrintDaily());

    this.btnDailyPastePlanilla.addEventListener('click', () => {
      this.requireSupervisor(() => this.openPasteModal(this.state.selectedDate, 'catering'));
    });
    this.btnDailyAddProduct.addEventListener('click', () => {
      this.requireSupervisor(() => this.openAddDemandModal(this.state.selectedDate, 'catering'));
    });
    this.btnPasteCateringQuick.addEventListener('click', () => {
      this.requireSupervisor(() => this.openPasteModal(this.state.selectedDate, 'catering'));
    });
    this.btnPasteSalidaQuick.addEventListener('click', () => {
      this.requireSupervisor(() => this.openPasteModal(this.state.selectedDate, 'salida'));
    });
    this.btnClearDailyDemand.addEventListener('click', () => {
      this.requireSupervisor(() => {
        if (confirm('¿Vaciar todos los pedidos cargados para este día?')) {
          window.pastryStore.clearDayDemand(this.state.selectedDate);
          this.toast('Pedidos del día vaciados');
        }
      });
    });

    // Cierre del día
    this.closeDayForm.addEventListener('submit', (e) => this.handleSaveCloseDay(e));

    // Nota de stock
    this.stockNoteForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const baseId = this.stockNoteBaseId.value;
      const note = this.stockNoteTextarea.value.trim();
      window.pastryStore.setStockEntry(this.state.selectedDate, baseId, {
        note,
        updatedBy: this.getOperatorName()
      });
      this.closeModal(this.modalStockNote);
      this.toast('Observación guardada', 'success');
    });

    // Vista Semanal
    this.btnPrevWeek.addEventListener('click', () => {
      this.state.weekReferenceDate = window.DateUtils.addDays(this.state.weekReferenceDate, -7);
      this.renderWeeklyView();
    });
    this.btnCurrentWeek.addEventListener('click', () => {
      this.state.weekReferenceDate = window.DateUtils.getTodayKey();
      this.renderWeeklyView();
    });
    this.btnNextWeek.addEventListener('click', () => {
      this.state.weekReferenceDate = window.DateUtils.addDays(this.state.weekReferenceDate, 7);
      this.renderWeeklyView();
    });

    this.weekDayFilterTabs.addEventListener('click', (e) => {
      const chip = e.target.closest('.filter-chip');
      if (!chip) return;
      const filter = chip.getAttribute('data-filter');
      if (filter === 'resumen') {
        this.weeklySummarySection.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }
      this.state.weekDayFilter = filter;
      this.weekDayFilterTabs.querySelectorAll('.filter-chip').forEach(c => c.classList.toggle('active', c === chip));
      this.renderWeeklyView();
    });

    this.printWeeklySummaryCheckbox.addEventListener('change', () => {
      this.state.printWeeklySummary = this.printWeeklySummaryCheckbox.checked;
      this.weeklySummarySection.classList.toggle('print-active', this.state.printWeeklySummary);
      this.updateWeeklyPrintCount();
    });

    this.btnSelectAllPrint.addEventListener('click', () => {
      const week = window.pastryCalculator.getWeeklyProjection(this.state.weekReferenceDate);
      week.days.forEach(d => { this.state.printSelectedDays[d.dateKey] = true; });
      this.state.printWeeklySummary = true;
      this.renderWeeklyView();
    });

    this.btnSelectTodaySummaryPrint.addEventListener('click', () => {
      const today = window.DateUtils.getTodayKey();
      const week = window.pastryCalculator.getWeeklyProjection(this.state.weekReferenceDate);
      week.days.forEach(d => { this.state.printSelectedDays[d.dateKey] = (d.dateKey === today); });
      this.state.printWeeklySummary = true;
      this.renderWeeklyView();
    });

    this.btnUnselectAllPrint.addEventListener('click', () => {
      const week = window.pastryCalculator.getWeeklyProjection(this.state.weekReferenceDate);
      week.days.forEach(d => { this.state.printSelectedDays[d.dateKey] = false; });
      this.state.printWeeklySummary = false;
      this.renderWeeklyView();
    });

    this.btnPrintWeeklySelected.addEventListener('click', () => this.handlePrintWeekly());

    // Modal Pegar Planilla
    this.pasteSectorToggle.addEventListener('change', () => {
      this.updatePasteSectorHint();
      this.handlePasteInputChange();
    });
    this.pasteColOrderSelect.addEventListener('change', () => this.handlePasteInputChange());
    this.pasteExcelTextarea.addEventListener('input', () => this.handlePasteInputChange());
    this.btnClearPasteText.addEventListener('click', () => {
      this.pasteExcelTextarea.value = '';
      this.handlePasteInputChange();
      this.pasteExcelTextarea.focus();
    });
    this.btnConfirmImportPaste.addEventListener('click', () => this.handleConfirmImportPaste());

    // Modal Agregar Producto Manual
    this.addDemandSectorToggle.addEventListener('change', () => {
      this.state.selectedProductToAdd = null;
      this.addDemandSelectedBox.style.display = 'none';
      this.btnConfirmAddDemand.disabled = true;
      this.renderAddDemandResults();
    });
    this.addDemandSearchInput.addEventListener('input', () => this.renderAddDemandResults());
    this.modalAddDemand.querySelectorAll('.quick-demand-qty').forEach(btn => {
      btn.addEventListener('click', () => {
        const add = parseInt(btn.getAttribute('data-add'), 10) || 0;
        const curr = parseInt(this.addDemandQtyInput.value, 10) || 0;
        this.addDemandQtyInput.value = curr + add;
      });
    });
    this.btnConfirmAddDemand.addEventListener('click', () => this.handleConfirmAddDemand());

    // Vista Admin
    this.adminProductSearchInput.addEventListener('input', (e) => {
      this.state.adminSearch = e.target.value;
      this.renderAdminProducts();
    });
    this.adminSectorFilter.addEventListener('click', (e) => {
      const chip = e.target.closest('.filter-chip');
      if (!chip) return;
      this.state.adminSectorFilter = chip.getAttribute('data-sector');
      this.adminSectorFilter.querySelectorAll('.filter-chip').forEach(c => c.classList.toggle('active', c === chip));
      this.renderAdminProducts();
    });
    this.btnOpenNewProductModal.addEventListener('click', () => this.openProductModal());
    this.btnOpenNewBaseModal.addEventListener('click', () => this.openBaseModal());
    this.btnAddRecipeRow.addEventListener('click', () => this.addRecipeRow());
    this.productForm.addEventListener('submit', (e) => this.handleSaveProduct(e));
    this.baseForm.addEventListener('submit', (e) => this.handleSaveBase(e));

    // Modal Configuración & Firebase
    this.btnConnectFirebase.addEventListener('click', () => this.handleConnectFirebase());
    this.btnDisconnectFirebase.addEventListener('click', () => this.handleDisconnectFirebase());
    this.btnPushLocalToCloud.addEventListener('click', async () => {
      try {
        await window.storageAdapter.pushFullStateToCloud(window.pastryStore.data);
        this.toast('Datos locales subidos a Firebase Firestore', 'success');
      } catch (err) {
        this.toast(`Error al subir: ${err.message}`, 'error');
      }
    });
    this.btnSaveGeneralSettings.addEventListener('click', () => this.handleSaveGeneralSettings());
    this.btnExportJSON.addEventListener('click', () => this.handleExportJSON());
    this.importJSONInput.addEventListener('change', (e) => this.handleImportJSON(e));
    this.btnClearHistoryRecords.addEventListener('click', () => {
      if (confirm('¿Vaciar todo el historial diario (stock y pedidos)? El catálogo de postres y productos se conservará.')) {
        window.pastryStore.clearAllDailyRecords();
        this.toast('Historial diario vaciado');
      }
    });
    this.btnResetDemoData.addEventListener('click', () => {
      if (confirm('¿Restablecer los postres, productos e historial a los datos de demostración iniciales?')) {
        window.pastryStore.resetToDefaults();
        this.toast('Datos de demostración restablecidos', 'success');
      }
    });

    // Cierre de modales (botones X, overlay y ESC)
    document.querySelectorAll('.modal-close-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const modal = btn.closest('.modal-overlay');
        if (modal) this.closeModal(modal);
      });
    });
    document.querySelectorAll('.modal-overlay').forEach(overlay => {
      overlay.addEventListener('click', (e) => {
        if (e.target === overlay) this.closeModal(overlay);
      });
    });
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        const open = document.querySelector('.modal-overlay.open');
        if (open) this.closeModal(open);
      }
    });
  },

  /* ====================================================
     SUPERVISOR & NAVEGACIÓN
  ==================================================== */
  requireSupervisor(actionFn) {
    if (this.state.isSupervisor) {
      actionFn();
      return;
    }
    this.state.pendingSupervisorAction = actionFn;
    this.openPinModal();
  },

  openPinModal() {
    this.pinInput.value = '';
    this.pinErrorMsg.style.display = 'none';
    this.openModal(this.modalPin);
    setTimeout(() => this.pinInput.focus(), 50);
  },

  lockSupervisor() {
    this.state.isSupervisor = false;
    this.state.pendingSupervisorAction = null;
    if (this.state.currentView === 'admin') {
      this.switchView('diario');
    }
    this.updateSupervisorUI();
    this.render();
    this.toast('Modo Supervisor bloqueado');
  },

  updateSupervisorUI() {
    const sup = this.state.isSupervisor;
    this.supervisorBanner.style.display = sup ? 'block' : 'none';
    this.navAdminLockIcon.style.display = sup ? 'none' : 'inline';
    this.btnToggleSupervisor.className = `btn btn-sm ${sup ? 'btn-supervisor-unlocked' : 'btn-supervisor-locked'}`;
    this.supervisorBtnIcon.textContent = sup ? '🔓' : '🔒';
    this.supervisorBtnText.textContent = sup ? 'Supervisor OK' : 'Supervisor';

    this.btnDailyPastePlanilla.innerHTML = sup ? '📋 Pegar Producción (Sistema)' : '🔒 Pegar Producción';
    this.btnDailyAddProduct.innerHTML = sup ? '+ Agregar Producto' : '🔒 + Producto';
  },

  switchView(viewName) {
    this.state.currentView = viewName;
    this.navButtons.forEach(btn => {
      const isAct = btn.getAttribute('data-view') === viewName;
      btn.classList.toggle('active', isAct);
      btn.setAttribute('aria-selected', String(isAct));
    });
    Object.entries(this.views).forEach(([k, el]) => {
      el.classList.toggle('active', k === viewName);
    });
    this.render();
  },

  setSelectedDate(dateKey) {
    this.state.selectedDate = dateKey;
    this.renderDailyView();
  },

  updateSyncBadge(status) {
    if (!this.syncStatusPill) return;
    this.syncStatusPill.classList.remove('sync-local', 'sync-cloud', 'sync-error');

    if (status.mode === 'cloud') {
      this.syncStatusPill.classList.add('sync-cloud');
      this.syncStatusText.textContent = `En vivo (${status.projectId})`;
      if (this.settingsCloudStatusBadge) {
        this.settingsCloudStatusBadge.textContent = `🟢 Conectado: ${status.projectId}`;
        this.settingsCloudStatusBadge.className = 'badge-tag badge-open';
      }
      if (this.btnPushLocalToCloud) this.btnPushLocalToCloud.style.display = 'inline-flex';
    } else if (status.mode === 'connecting') {
      this.syncStatusPill.classList.add('sync-local');
      this.syncStatusText.textContent = 'Conectando nube...';
    } else if (status.mode === 'error') {
      this.syncStatusPill.classList.add('sync-error');
      this.syncStatusText.textContent = 'Error Nube (Caché Local)';
      this.syncStatusPill.title = status.errorMessage || 'Error de conexión';
      if (this.settingsCloudStatusBadge) {
        this.settingsCloudStatusBadge.textContent = `⚠️ ${status.errorMessage || 'Error'}`;
        this.settingsCloudStatusBadge.className = 'badge-tag badge-deviation-neg';
      }
    } else {
      this.syncStatusPill.classList.add('sync-local');
      this.syncStatusText.textContent = 'Modo Local';
      if (this.settingsCloudStatusBadge) {
        this.settingsCloudStatusBadge.textContent = '🟡 Modo Local (sin nube)';
        this.settingsCloudStatusBadge.className = 'badge-tag badge-catering';
      }
      if (this.btnPushLocalToCloud) this.btnPushLocalToCloud.style.display = 'none';
    }
  },

  /* ====================================================
     RENDER PRINCIPAL
  ==================================================== */
  render() {
    const settings = window.pastryStore.getSettings();
    if (settings.plantName) {
      this.headerPlantTitle.textContent = settings.plantName;
    }

    if (this.state.currentView === 'diario') this.renderDailyView();
    else if (this.state.currentView === 'semana') this.renderWeeklyView();
    else if (this.state.currentView === 'historial') this.renderHistoryView();
    else if (this.state.currentView === 'admin') this.renderAdminView();
  },

  /* ====================================================
     VISTA 1: TABLERO DIARIO
  ==================================================== */
  renderDailyView() {
    const dateKey = this.state.selectedDate;
    const todayKey = window.DateUtils.getTodayKey();
    const report = window.pastryCalculator.getDailyBoardReport(dateKey);
    const isClosed = report.status === 'cerrado';

    this.selectedDateInput.value = dateKey;
    const prefix = dateKey === todayKey ? 'HOY · ' :
                   dateKey === window.DateUtils.addDays(todayKey, -1) ? 'AYER · ' :
                   dateKey === window.DateUtils.addDays(todayKey, 1) ? 'MAÑANA · ' : '';
    this.dailyLongDateTitle.textContent = `${prefix}${window.DateUtils.formatLong(dateKey)}`;

    if (isClosed) {
      this.dailyStatusBadge.textContent = `🔒 Cerrado (${report.closedBy || 'Turno'})`;
      this.dailyStatusBadge.className = 'badge-tag badge-closed';
      this.btnOpenCloseDayModal.style.display = 'none';
      this.btnReopenDay.style.display = 'inline-flex';
      this.btnConfirmAllCarryover.style.display = 'none';
    } else {
      this.dailyStatusBadge.textContent = '🟢 Día Abierto';
      this.dailyStatusBadge.className = 'badge-tag badge-open';
      this.btnOpenCloseDayModal.style.display = 'inline-flex';
      this.btnReopenDay.style.display = 'none';
      const pendingCount = report.rows.filter(r => !r.hasPhysicalOpening).length;
      this.btnConfirmAllCarryover.style.display = pendingCount > 0 ? 'inline-flex' : 'none';
      this.btnConfirmAllCarryover.textContent = `✓ Confirmar arrastre de ayer (${pendingCount})`;
    }

    this.dailyLastUpdatedText.textContent = report.summary.lastUpdatedAt
      ? `Último cambio: ${window.DateUtils.formatTime(report.summary.lastUpdatedAt)} hs`
      : 'Sin recuentos cargados todavía';

    // KPIs
    const s = report.summary;
    this.kpiToProduceVal.textContent = window.pastryCalculator.formatQty(s.totalToProduce);
    this.kpiToProduceSub.textContent = s.shortagesCount > 0
      ? `${s.shortagesCount} postre(s) con faltante`
      : 'Todo cubierto con stock';
    this.kpiToProduceCard.classList.toggle('kpi-danger-active', s.totalToProduce > 0);

    this.kpiRequiredVal.textContent = window.pastryCalculator.formatQty(s.totalRequired);
    this.kpiRequiredSub.textContent = `Cat. ${s.totalCateringUnits} · Sal. ${s.totalSalidaUnits} prod.`;
    this.kpiAvailableVal.textContent = window.pastryCalculator.formatQty(s.totalAvailable);
    this.kpiCountedVal.textContent = `${s.countedTodayCount}/${s.totalBases}`;
    this.kpiDeviationsVal.textContent = String(s.deviationsCount);
    this.kpiDeviationsCard.classList.toggle('kpi-warning-active', s.deviationsCount > 0);

    this.renderDailyBoard(report);
    this.renderDailyDemand(report);
  },

  renderDailyBoard(existingReport) {
    const report = existingReport || window.pastryCalculator.getDailyBoardReport(this.state.selectedDate);
    const isClosed = report.status === 'cerrado';
    const searchNorm = window.PasteParser.normalize(this.state.dailySearch);

    const filteredRows = report.rows.filter(r => {
      if (this.state.dailyFilter === 'producir' && !r.isShortage) return false;
      if (this.state.dailyFilter === 'pendientes' && r.hasPhysicalOpening) return false;
      if (this.state.dailyFilter === 'desvio' && r.deviation === 0) return false;
      if (searchNorm) {
        const hay = window.PasteParser.normalize(`${r.name} ${r.category}`);
        if (!hay.includes(searchNorm)) return false;
      }
      return true;
    });

    if (filteredRows.length === 0) {
      this.dailyBoardTableBody.innerHTML = `
        <tr>
          <td colspan="7" class="empty-state">No hay postres que coincidan con el filtro seleccionado.</td>
        </tr>
      `;
      return;
    }

    const fmt = (n) => window.pastryCalculator.formatQty(n);

    this.dailyBoardTableBody.innerHTML = filteredRows.map(r => {
      const prevLabel = r.prevDateKey
        ? `${window.DateUtils.formatShort(r.prevDateKey)} · ${r.prevSource === 'cierre_fisico' ? 'Cierre' : 'Proy.'}`
        : 'Sin registro previo';

      const deviationBadge = r.deviation < 0
        ? `<span class="badge-deviation-neg" title="Diferencia respecto a lo que quedó ayer">Desvío ${fmt(r.deviation)}</span>`
        : (r.deviation > 0
          ? `<span class="badge-deviation-pos" title="Diferencia respecto a lo que quedó ayer">+${fmt(r.deviation)} vs ayer</span>`
          : '');

      const openingStateLabel = r.hasPhysicalOpening
        ? `<span style="color: var(--success-text); font-weight: 700;">✓ Contado${r.updatedAt ? ' ' + window.DateUtils.formatTime(r.updatedAt) : ''}</span>`
        : `<span style="color: var(--primary-text);">Arrastre ayer</span>`;

      let statusHtml;
      if (r.isShortage) {
        statusHtml = `<span class="status-badge-lg status-produce">⚠️ PRODUCIR ${fmt(r.toProduce)}</span>`;
      } else if (r.isLowStock) {
        statusHtml = `<span class="status-badge-lg status-low">⚡ Quedan ${fmt(r.closingStock)} (Mín. ${fmt(r.minStock)})</span>`;
      } else {
        statusHtml = `<span class="status-badge-lg status-ok">✓ Quedan ${fmt(r.closingStock)}</span>`;
      }

      const disabledAttr = isClosed ? 'disabled' : '';

      return `
        <tr class="${r.isShortage ? 'tr-shortage' : ''}">
          <td>
            <div class="base-title-cell">${this.escapeHtml(r.name)}</div>
            <div class="base-meta-line">
              <span class="cat-pill">${this.escapeHtml(r.category)}</span>
              <span>Unidad: ${this.escapeHtml(r.unit)}</span>
              ${r.updatedBy ? `<span>· ${this.escapeHtml(r.updatedBy)}</span>` : ''}
            </div>
            ${r.note ? `<div class="base-meta-line note-preview">📝 ${this.escapeHtml(r.note)}</div>` : ''}
          </td>

          <td class="col-center">
            <div class="prev-stock-box">
              <span class="prev-stock-num">${fmt(r.prevStock)}</span>
              <span class="prev-stock-sub">${this.escapeHtml(prevLabel)}</span>
            </div>
          </td>

          <td class="col-center">
            <div class="qty-stepper ${r.hasPhysicalOpening ? 'stepper-counted' : 'stepper-carryover'}">
              <button type="button" class="qty-btn btn-stock-step" data-base="${r.baseId}" data-field="openingStock" data-step="-1" ${disabledAttr}>−</button>
              <input type="number" min="0" step="any" class="qty-input input-stock-val" data-base="${r.baseId}" data-field="openingStock" value="${fmt(r.openingStock)}" ${disabledAttr}>
              <button type="button" class="qty-btn btn-stock-step" data-base="${r.baseId}" data-field="openingStock" data-step="1" ${disabledAttr}>+</button>
            </div>
            <div class="stepper-caption">
              ${openingStateLabel}
              ${deviationBadge}
            </div>
          </td>

          <td class="col-center">
            <div class="qty-stepper">
              <button type="button" class="qty-btn btn-stock-step" data-base="${r.baseId}" data-field="producedQty" data-step="-1" ${disabledAttr}>−</button>
              <input type="number" min="0" step="any" class="qty-input input-stock-val" data-base="${r.baseId}" data-field="producedQty" value="${fmt(r.producedQty)}" ${disabledAttr}>
              <button type="button" class="qty-btn btn-stock-step" data-base="${r.baseId}" data-field="producedQty" data-step="1" ${disabledAttr}>+</button>
            </div>
            <div class="stepper-caption">
              Disp. total: <strong>${fmt(r.availableStock)}</strong>
            </div>
          </td>

          <td class="col-center">
            ${r.requiredQty > 0 ? `
              <button type="button" class="req-pill-btn btn-open-breakdown" data-base="${r.baseId}" data-date="${this.state.selectedDate}" title="Ver detalle de productos Catering y Salida">
                ${fmt(r.requiredQty)} <small>ℹ</small>
              </button>
              <div class="stepper-caption">Cat ${fmt(r.reqCatering)} / Sal ${fmt(r.reqSalida)}</div>
            ` : `<span class="req-zero">0</span>`}
          </td>

          <td class="col-right">
            ${statusHtml}
            ${r.hasPhysicalClosing ? `<div class="stepper-caption" style="justify-content: flex-end;">Cierre físico registrado</div>` : ''}
          </td>

          <td class="col-right no-print">
            <button type="button" class="btn-icon-only btn-edit-note ${r.note ? 'has-note' : ''}" data-base="${r.baseId}" title="${r.note ? 'Editar observación' : 'Agregar observación / merma'}" ${disabledAttr}>
              📝
            </button>
          </td>
        </tr>
      `;
    }).join('');

    // Eventos de steppers e inputs del Tablero Diario
    this.dailyBoardTableBody.querySelectorAll('.btn-stock-step').forEach(btn => {
      btn.addEventListener('click', () => {
        const baseId = btn.getAttribute('data-base');
        const field = btn.getAttribute('data-field');
        const step = parseFloat(btn.getAttribute('data-step')) || 0;
        const row = report.rows.find(x => x.baseId === baseId);
        if (!row) return;
        const current = field === 'producedQty' ? row.producedQty : row.openingStock;
        const nextVal = Math.max(0, window.pastryCalculator.roundQty(current + step));
        window.pastryStore.setStockEntry(this.state.selectedDate, baseId, {
          [field]: nextVal,
          updatedBy: this.getOperatorName()
        });
      });
    });

    this.dailyBoardTableBody.querySelectorAll('.input-stock-val').forEach(input => {
      input.addEventListener('change', () => {
        const baseId = input.getAttribute('data-base');
        const field = input.getAttribute('data-field');
        const val = Math.max(0, parseFloat(input.value) || 0);
        window.pastryStore.setStockEntry(this.state.selectedDate, baseId, {
          [field]: val,
          updatedBy: this.getOperatorName()
        });
      });
    });

    this.dailyBoardTableBody.querySelectorAll('.btn-open-breakdown').forEach(btn => {
      btn.addEventListener('click', () => {
        this.openBreakdownModal(btn.getAttribute('data-base'), btn.getAttribute('data-date'));
      });
    });

    this.dailyBoardTableBody.querySelectorAll('.btn-edit-note').forEach(btn => {
      btn.addEventListener('click', () => {
        const baseId = btn.getAttribute('data-base');
        const row = report.rows.find(x => x.baseId === baseId);
        if (!row) return;
        this.stockNoteBaseId.value = baseId;
        this.modalStockNoteTitle.textContent = `Observación · ${row.name}`;
        this.stockNoteTextarea.value = row.note || '';
        this.openModal(this.modalStockNote);
      });
    });
  },

  renderDailyDemand(report) {
    const demand = report.demandList || [];
    const sup = this.state.isSupervisor;

    this.dailyDemandCountTag.textContent = `${demand.length} producto(s)`;
    this.btnClearDailyDemand.style.display = (sup && demand.length > 0) ? 'inline-flex' : 'none';

    if (demand.length === 0) {
      this.dailyDemandTableWrapper.innerHTML = `
        <div class="empty-state">
          <p>Todavía no hay producción cargada del sistema de la empresa para el <strong>${window.DateUtils.formatShort(report.dateKey)}</strong>.</p>
          <p style="margin-top: 0.35rem; font-size: 0.78rem;">El Supervisor puede pegarla con <strong>📋 Pegar Catering</strong> o <strong>📋 Pegar Salida</strong>.</p>
        </div>
      `;
      return;
    }

    const rowsHtml = demand.map(item => {
      const prod = window.pastryStore.getProductById(item.productId);
      const name = prod ? prod.name : 'Producto eliminado';
      const code = prod?.code ? `[${prod.code}] ` : '';
      const recipe = prod ? window.pastryCalculator.getProductRecipeSummary(prod) : '';
      const qCat = item.qtyCatering || 0;
      const qSal = item.qtySalida || 0;

      const cellQty = (sector, val) => {
        if (!sup) {
          return val > 0 ? `<strong class="badge-tag ${sector === 'salida' ? 'badge-salida' : 'badge-catering'}">${val}</strong>` : `<span class="req-zero">0</span>`;
        }
        return `
          <div class="qty-stepper">
            <button type="button" class="qty-btn btn-dem-step" data-prod="${item.productId}" data-sector="${sector}" data-step="-1">−</button>
            <input type="number" min="0" class="qty-input input-dem-qty" data-prod="${item.productId}" data-sector="${sector}" value="${val}">
            <button type="button" class="qty-btn btn-dem-step" data-prod="${item.productId}" data-sector="${sector}" data-step="1">+</button>
          </div>
        `;
      };

      return `
        <tr>
          <td>
            <div style="font-weight: 700;">${this.escapeHtml(code + name)}</div>
            <div class="muted-meta">${this.escapeHtml(recipe)}</div>
          </td>
          <td class="col-center">${cellQty('catering', qCat)}</td>
          <td class="col-center">${cellQty('salida', qSal)}</td>
          <td class="col-center"><strong>${qCat + qSal}</strong></td>
          ${sup ? `
            <td class="col-right no-print">
              <button type="button" class="btn-icon-only danger btn-remove-dem" data-prod="${item.productId}" title="Quitar del día">🗑</button>
            </td>
          ` : ''}
        </tr>
      `;
    }).join('');

    this.dailyDemandTableWrapper.innerHTML = `
      <table class="clean-table">
        <thead>
          <tr>
            <th>Producto del Sistema</th>
            <th class="col-center">🍽️ Catering</th>
            <th class="col-center">🚚 Salida</th>
            <th class="col-center">Total</th>
            ${sup ? '<th class="col-right no-print" style="width: 50px;">Quitar</th>' : ''}
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    `;

    if (sup) {
      this.dailyDemandTableWrapper.querySelectorAll('.btn-dem-step').forEach(btn => {
        btn.addEventListener('click', () => {
          const prodId = btn.getAttribute('data-prod');
          const sec = btn.getAttribute('data-sector');
          const step = parseInt(btn.getAttribute('data-step'), 10);
          const item = demand.find(d => d.productId === prodId);
          if (!item) return;
          const cur = sec === 'salida' ? (item.qtySalida || 0) : (item.qtyCatering || 0);
          window.pastryStore.updateDemandQty(this.state.selectedDate, prodId, Math.max(0, cur + step), sec);
        });
      });

      this.dailyDemandTableWrapper.querySelectorAll('.input-dem-qty').forEach(input => {
        input.addEventListener('change', () => {
          const prodId = input.getAttribute('data-prod');
          const sec = input.getAttribute('data-sector');
          window.pastryStore.updateDemandQty(this.state.selectedDate, prodId, Math.max(0, parseInt(input.value, 10) || 0), sec);
        });
      });

      this.dailyDemandTableWrapper.querySelectorAll('.btn-remove-dem').forEach(btn => {
        btn.addEventListener('click', () => {
          window.pastryStore.removeDemandFromDay(this.state.selectedDate, btn.getAttribute('data-prod'));
        });
      });
    }
  },

  handleConfirmAllCarryover() {
    const report = window.pastryCalculator.getDailyBoardReport(this.state.selectedDate);
    const map = {};
    report.rows.forEach(r => {
      if (!r.hasPhysicalOpening) {
        map[r.baseId] = r.prevStock;
      }
    });
    const count = window.pastryStore.confirmAllCarryover(this.state.selectedDate, map, this.getOperatorName());
    if (count > 0) {
      this.toast(`Arrastre confirmado para ${count} postre(s)`, 'success');
    }
  },

  openCloseDayModal() {
    const report = window.pastryCalculator.getDailyBoardReport(this.state.selectedDate);
    const fmt = (n) => window.pastryCalculator.formatQty(n);

    this.modalCloseDayTitle.textContent = `📦 Registrar Cierre · ${window.DateUtils.formatShort(this.state.selectedDate)}`;
    this.closeDayOperatorInput.value = this.getOperatorName();

    this.closeDayTableBody.innerHTML = report.rows.map(r => `
      <tr>
        <td>
          <strong>${this.escapeHtml(r.name)}</strong>
          <div class="muted-meta">${this.escapeHtml(r.unit)}</div>
        </td>
        <td class="col-center">${fmt(r.availableStock)}</td>
        <td class="col-center">${fmt(r.requiredQty)}</td>
        <td class="col-center"><strong>${fmt(r.projectedClosing)}</strong></td>
        <td class="col-right">
          <input type="number" min="0" step="any" class="form-control form-control-sm input-close-val"
            data-base="${r.baseId}" value="${fmt(r.closingStock)}" style="text-align: center; font-weight: 800;">
        </td>
      </tr>
    `).join('');

    this.openModal(this.modalCloseDay);
  },

  handleSaveCloseDay(e) {
    e.preventDefault();
    const operator = this.closeDayOperatorInput.value.trim() || this.getOperatorName();
    const closingMap = {};
    this.closeDayTableBody.querySelectorAll('.input-close-val').forEach(inp => {
      closingMap[inp.getAttribute('data-base')] = Math.max(0, parseFloat(inp.value) || 0);
    });
    window.pastryStore.closeDay(this.state.selectedDate, closingMap, operator);
    this.closeModal(this.modalCloseDay);
    this.toast('Cierre del día guardado. Quedó listo como arrastre para mañana.', 'success');
  },

  /* ====================================================
     VISTA 2: SEMANA (PROYECCIÓN CON FECHAS REALES)
  ==================================================== */
  renderWeeklyView() {
    const week = window.pastryCalculator.getWeeklyProjection(this.state.weekReferenceDate);
    const todayKey = window.DateUtils.getTodayKey();
    const fmt = (n) => window.pastryCalculator.formatQty(n);

    this.weekRangeTitle.textContent = `Semana del ${week.weekRangeLabel}`;

    const visibleDays = week.days.filter(d => this.state.weekDayFilter === 'todos' || this.state.weekDayFilter === d.dayKey);

    this.weekDaysContainer.innerHTML = visibleDays.map(d => {
      const isToday = d.dateKey === todayKey;
      const isPrint = !!this.state.printSelectedDays[d.dateKey];
      const activeBases = d.bases.filter(b => b.required > 0);
      const totalProdUnits = d.demand.reduce((acc, i) => acc + (i.qty || 0), 0);

      return `
        <div class="day-card ${isToday ? 'is-today' : ''} ${isPrint ? 'print-active' : ''}" data-date="${d.dateKey}">
          <div class="day-card-header">
            <div class="day-title-wrap">
              <label class="print-card-checkbox-label no-print">
                <input type="checkbox" class="chk-print-week-day" data-date="${d.dateKey}" ${isPrint ? 'checked' : ''}>
                <span>Imprimir</span>
              </label>
              <span class="day-name">${d.name} ${d.shortDate}</span>
              ${isToday ? '<span class="badge-tag badge-today">HOY</span>' : ''}
              ${d.status === 'cerrado' ? '<span class="badge-tag badge-closed">Cerrado</span>' : ''}
              <span class="muted-meta">(${d.demand.length} prod. · ${totalProdUnits} un.)</span>
            </div>

            <div class="day-card-actions no-print">
              <button type="button" class="btn btn-outline btn-sm btn-jump-daily" data-date="${d.dateKey}">Abrir Tablero</button>
              <button type="button" class="btn btn-catering btn-sm btn-week-paste" data-date="${d.dateKey}" data-sector="catering">📋 Pegar</button>
              <button type="button" class="btn btn-primary btn-sm btn-week-add" data-date="${d.dateKey}">+ Producto</button>
            </div>
          </div>

          <div class="day-card-split">
            <div class="day-split-left">
              <div class="day-subheading">
                <span>📦 Productos a Elaborar</span>
                <span>${d.demand.length} ítem(s)</span>
              </div>
              <div class="table-responsive">
                ${d.demand.length === 0 ? `<div class="empty-state">Sin pedidos cargados para el ${d.name} ${d.shortDate}.</div>` : `
                  <table class="clean-table table-compact">
                    <thead>
                      <tr>
                        <th>Producto</th>
                        <th class="col-center">Cat.</th>
                        <th class="col-center">Sal.</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${d.demand.map(item => {
                        const prod = window.pastryStore.getProductById(item.productId);
                        return `
                          <tr>
                            <td><strong>${this.escapeHtml(prod ? prod.name : 'Desconocido')}</strong></td>
                            <td class="col-center">${item.qtyCatering || 0}</td>
                            <td class="col-center">${item.qtySalida || 0}</td>
                          </tr>
                        `;
                      }).join('')}
                    </tbody>
                  </table>
                `}
              </div>
            </div>

            <div class="day-split-right">
              <div class="day-subheading">
                <span>🍰 Postres Requeridos (${activeBases.length})</span>
                ${d.shortagesCount > 0
                  ? `<span style="color: var(--danger);">⚠️ Faltan ${d.shortagesCount}</span>`
                  : `<span style="color: var(--success-text);">✓ Stock OK</span>`}
              </div>
              <div class="table-responsive">
                ${activeBases.length === 0 ? `<div class="empty-state">Sin consumo proyectado.</div>` : `
                  <table class="clean-table table-compact">
                    <thead>
                      <tr>
                        <th>Postre Base</th>
                        <th class="col-center">Disp.</th>
                        <th class="col-center">Pedido</th>
                        <th class="col-right">Saldo / Producir</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${activeBases.map(b => `
                        <tr class="${b.isShortage ? 'tr-shortage' : ''}">
                          <td><strong>${this.escapeHtml(b.name)}</strong></td>
                          <td class="col-center">${fmt(b.startStock + b.produced)}</td>
                          <td class="col-center">
                            <button type="button" class="req-pill-btn btn-open-breakdown" data-base="${b.baseId}" data-date="${d.dateKey}" style="padding: 0.15rem 0.45rem; font-size: 0.78rem;">
                              ${fmt(b.required)}
                            </button>
                          </td>
                          <td class="col-right">
                            ${b.isShortage
                              ? `<span class="badge-deviation-neg">PRODUCIR ${fmt(b.toProduce)}</span>`
                              : `<span class="badge-tag badge-open">${fmt(b.remaining)}</span>`}
                          </td>
                        </tr>
                      `).join('')}
                    </tbody>
                  </table>
                `}
              </div>
            </div>
          </div>
        </div>
      `;
    }).join('');

    // Resumen semanal
    this.printWeeklySummaryCheckbox.checked = this.state.printWeeklySummary;
    this.weeklySummarySection.classList.toggle('print-active', this.state.printWeeklySummary);

    this.weeklySummaryTableBody.innerHTML = week.summaryRows.map(r => `
      <tr class="${r.isShortage ? 'tr-shortage' : ''}">
        <td><strong>${this.escapeHtml(r.name)}</strong> <span class="muted-meta">(${this.escapeHtml(r.unit)})</span></td>
        <td class="col-center">${fmt(r.startWeekStock)}</td>
        <td class="col-center">${fmt(r.totalProduced)}</td>
        <td class="col-center"><strong>${fmt(r.totalRequired)}</strong></td>
        <td class="col-right">
          ${r.isShortage
            ? `<span class="status-badge-lg status-produce">PRODUCIR ${fmt(r.toProduceWeek)}</span>`
            : `<span class="status-badge-lg status-ok">Saldo ${fmt(r.endWeekBalance)}</span>`}
        </td>
      </tr>
    `).join('');

    // Eventos de tarjetas semanales
    this.weekDaysContainer.querySelectorAll('.chk-print-week-day').forEach(chk => {
      chk.addEventListener('change', () => {
        const dk = chk.getAttribute('data-date');
        this.state.printSelectedDays[dk] = chk.checked;
        chk.closest('.day-card').classList.toggle('print-active', chk.checked);
        this.updateWeeklyPrintCount();
      });
    });

    this.weekDaysContainer.querySelectorAll('.btn-jump-daily').forEach(btn => {
      btn.addEventListener('click', () => {
        this.state.selectedDate = btn.getAttribute('data-date');
        this.switchView('diario');
      });
    });

    this.weekDaysContainer.querySelectorAll('.btn-week-paste').forEach(btn => {
      btn.addEventListener('click', () => {
        const dk = btn.getAttribute('data-date');
        const sec = btn.getAttribute('data-sector') || 'catering';
        this.requireSupervisor(() => this.openPasteModal(dk, sec));
      });
    });

    this.weekDaysContainer.querySelectorAll('.btn-week-add').forEach(btn => {
      btn.addEventListener('click', () => {
        const dk = btn.getAttribute('data-date');
        this.requireSupervisor(() => this.openAddDemandModal(dk, 'catering'));
      });
    });

    this.weekDaysContainer.querySelectorAll('.btn-open-breakdown').forEach(btn => {
      btn.addEventListener('click', () => {
        this.openBreakdownModal(btn.getAttribute('data-base'), btn.getAttribute('data-date'));
      });
    });

    this.updateWeeklyPrintCount();
  },

  updateWeeklyPrintCount() {
    const week = window.pastryCalculator.getWeeklyProjection(this.state.weekReferenceDate);
    let count = 0;
    week.days.forEach(d => {
      if (this.state.printSelectedDays[d.dateKey]) count++;
    });
    if (this.state.printWeeklySummary) count++;
    if (this.printSelectedCount) this.printSelectedCount.textContent = String(count);
  },

  /* ====================================================
     VISTA 3: HISTORIAL Y DESVÍOS
  ==================================================== */
  renderHistoryView() {
    const history = window.pastryCalculator.getHistorySummaryList();
    const fmt = (n) => window.pastryCalculator.formatQty(n);

    if (history.length === 0) {
      this.historyDaysTableBody.innerHTML = `<tr><td colspan="6" class="empty-state">Todavía no hay días registrados.</td></tr>`;
    } else {
      this.historyDaysTableBody.innerHTML = history.map(h => `
        <tr>
          <td>
            <strong>${this.escapeHtml(h.dateShort)}</strong>
            <div class="muted-meta">${this.escapeHtml(h.dateLong)}</div>
          </td>
          <td>
            ${h.status === 'cerrado'
              ? `<span class="badge-tag badge-closed">🔒 Cerrado</span>`
              : `<span class="badge-tag badge-open">Abierto</span>`}
          </td>
          <td class="col-center">${h.countedTodayCount} postres</td>
          <td class="col-center"><strong>${fmt(h.totalRequired)}</strong></td>
          <td class="col-center">
            ${h.deviationsCount > 0
              ? `<span class="badge-deviation-neg">${h.deviationsCount} desvío(s)</span>`
              : `<span class="muted-meta">0</span>`}
          </td>
          <td class="col-right">
            <button type="button" class="btn btn-outline btn-sm btn-open-history-date" data-date="${h.dateKey}">Ver día</button>
          </td>
        </tr>
      `).join('');

      this.historyDaysTableBody.querySelectorAll('.btn-open-history-date').forEach(btn => {
        btn.addEventListener('click', () => {
          this.state.selectedDate = btn.getAttribute('data-date');
          this.switchView('diario');
        });
      });
    }

    // Recopilar todos los desvíos en fechas registradas
    const deviations = [];
    history.forEach(h => {
      const rep = window.pastryCalculator.getDailyBoardReport(h.dateKey);
      rep.rows.forEach(r => {
        if (r.deviation !== 0) {
          deviations.push({
            dateKey: h.dateKey,
            dateShort: h.dateShort,
            baseName: r.name,
            prevStock: r.prevStock,
            openingStock: r.openingStock,
            deviation: r.deviation,
            note: r.note,
            updatedBy: r.updatedBy
          });
        }
      });
    });

    if (deviations.length === 0) {
      this.historyDeviationsTableBody.innerHTML = `<tr><td colspan="6" class="empty-state">Sin diferencias registradas entre el cierre del día anterior y el conteo físico.</td></tr>`;
    } else {
      this.historyDeviationsTableBody.innerHTML = deviations.map(d => `
        <tr>
          <td><strong>${this.escapeHtml(d.dateShort)}</strong></td>
          <td>${this.escapeHtml(d.baseName)}</td>
          <td class="col-center">${fmt(d.prevStock)}</td>
          <td class="col-center"><strong>${fmt(d.openingStock)}</strong></td>
          <td class="col-center">
            <span class="${d.deviation < 0 ? 'badge-deviation-neg' : 'badge-deviation-pos'}">
              ${d.deviation > 0 ? '+' : ''}${fmt(d.deviation)}
            </span>
          </td>
          <td>
            <div style="font-size: 0.8rem;">${this.escapeHtml(d.note || '—')}</div>
            <div class="muted-meta">${this.escapeHtml(d.updatedBy || '')}</div>
          </td>
        </tr>
      `).join('');
    }
  },

  /* ====================================================
     VISTA 4: ADMINISTRACIÓN DE CATÁLOGO
  ==================================================== */
  renderAdminView() {
    this.renderAdminProducts();
    this.renderAdminBases();
  },

  renderAdminProducts() {
    const searchNorm = window.PasteParser.normalize(this.state.adminSearch);
    const secFilter = this.state.adminSectorFilter;

    let prods = window.pastryStore.getProducts();
    if (secFilter !== 'todos') prods = prods.filter(p => p.sector === secFilter);
    if (searchNorm) {
      prods = prods.filter(p => window.PasteParser.normalize(`${p.code} ${p.name}`).includes(searchNorm));
    }

    if (prods.length === 0) {
      this.adminProductsTableBody.innerHTML = `<tr><td colspan="4" class="empty-state">No se encontraron productos.</td></tr>`;
      return;
    }

    this.adminProductsTableBody.innerHTML = prods.map(p => `
      <tr>
        <td>
          <strong>${this.escapeHtml(p.name)}</strong>
          ${p.code ? `<div class="muted-meta">Código: ${this.escapeHtml(p.code)}</div>` : ''}
        </td>
        <td>
          <span class="badge-tag ${p.sector === 'salida' ? 'badge-salida' : 'badge-catering'}">
            ${p.sector === 'salida' ? '🚚 Salida' : '🍽️ Catering'}
          </span>
        </td>
        <td style="font-size: 0.8rem;">${this.escapeHtml(window.pastryCalculator.getProductRecipeSummary(p))}</td>
        <td class="col-right" style="white-space: nowrap;">
          <button type="button" class="btn-icon-only btn-edit-prod" data-id="${p.id}" title="Editar">✎</button>
          <button type="button" class="btn-icon-only danger btn-del-prod" data-id="${p.id}" title="Eliminar">🗑</button>
        </td>
      </tr>
    `).join('');

    this.adminProductsTableBody.querySelectorAll('.btn-edit-prod').forEach(btn => {
      btn.addEventListener('click', () => this.openProductModal(btn.getAttribute('data-id')));
    });
    this.adminProductsTableBody.querySelectorAll('.btn-del-prod').forEach(btn => {
      btn.addEventListener('click', () => {
        const prod = window.pastryStore.getProductById(btn.getAttribute('data-id'));
        if (prod && confirm(`¿Eliminar el producto "${prod.name}"?`)) {
          window.pastryStore.deleteProduct(prod.id);
          this.toast('Producto eliminado');
        }
      });
    });
  },

  renderAdminBases() {
    const bases = window.pastryStore.getPastryBases();
    if (bases.length === 0) {
      this.adminBasesTableBody.innerHTML = `<tr><td colspan="5" class="empty-state">No hay postres base cargados.</td></tr>`;
      return;
    }

    this.adminBasesTableBody.innerHTML = bases.map(b => {
      const used = window.pastryStore.getProductsUsingBase(b.id).length;
      return `
        <tr>
          <td><strong>${this.escapeHtml(b.name)}</strong></td>
          <td>
            <span class="cat-pill">${this.escapeHtml(b.category)}</span>
            <span class="muted-meta">· ${this.escapeHtml(b.unit)}</span>
          </td>
          <td class="col-center">${window.pastryCalculator.formatQty(b.minStock || 0)}</td>
          <td class="col-center">${used} prod.</td>
          <td class="col-right" style="white-space: nowrap;">
            <button type="button" class="btn-icon-only btn-edit-base" data-id="${b.id}" title="Editar">✎</button>
            <button type="button" class="btn-icon-only danger btn-del-base" data-id="${b.id}" title="Eliminar">🗑</button>
          </td>
        </tr>
      `;
    }).join('');

    this.adminBasesTableBody.querySelectorAll('.btn-edit-base').forEach(btn => {
      btn.addEventListener('click', () => this.openBaseModal(btn.getAttribute('data-id')));
    });
    this.adminBasesTableBody.querySelectorAll('.btn-del-base').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-id');
        try {
          if (confirm('¿Eliminar este postre base?')) {
            window.pastryStore.deletePastryBase(id);
            this.toast('Postre base eliminado');
          }
        } catch (err) {
          this.toast(err.message, 'error');
        }
      });
    });
  },

  /* ====================================================
     MODAL PEGAR PLANILLA DESDE SISTEMA / EXCEL
  ==================================================== */
  openPasteModal(dateKey, defaultSector = 'catering') {
    this.state.pastingToDateKey = dateKey;
    this.state.parsedPasteRows = [];
    this.modalPasteExcelTitle.textContent = `Pegar Producción · ${window.DateUtils.formatShort(dateKey)}`;
    this.setRadioValue('pasteSector', defaultSector);
    this.pasteExcelTextarea.value = '';
    this.pasteSummaryBar.style.display = 'none';
    this.pastePreviewContainer.style.display = 'none';
    this.btnConfirmImportPaste.disabled = true;
    this.updatePasteSectorHint();
    this.openModal(this.modalPasteExcel);
    setTimeout(() => this.pasteExcelTextarea.focus(), 60);
  },

  updatePasteSectorHint() {
    const sec = this.getRadioValue('pasteSector', 'catering');
    const prods = window.pastryStore.getProductsBySector(sec);
    this.pasteSectorHint.className = `sector-hint-box ${sec}`;
    this.pasteSectorHint.innerHTML = sec === 'salida'
      ? `<strong>🚚 Sector Salida (${prods.length} productos):</strong> buscará coincidencias únicamente en el catálogo de Salida / Planta.`
      : `<strong>🍽️ Sector Catering (${prods.length} productos):</strong> buscará coincidencias únicamente en el catálogo de Catering.`;
  },

  handlePasteInputChange() {
    const text = this.pasteExcelTextarea.value;
    const sec = this.getRadioValue('pasteSector', 'catering');
    const colOrder = this.pasteColOrderSelect.value;

    if (!text.trim()) {
      this.state.parsedPasteRows = [];
      this.pasteSummaryBar.style.display = 'none';
      this.pastePreviewContainer.style.display = 'none';
      this.btnConfirmImportPaste.disabled = true;
      return;
    }

    const parsed = window.PasteParser.parseText(text, sec, colOrder, window.pastryStore);
    this.state.parsedPasteRows = parsed.rows;
    this.renderPastePreview();
  },

  renderPastePreview() {
    const rows = this.state.parsedPasteRows || [];
    const sec = this.getRadioValue('pasteSector', 'catering');
    const otherSec = sec === 'catering' ? 'salida' : 'catering';
    const targetProds = window.pastryStore.getProductsBySector(sec);

    const matchedCount = rows.filter(r => r.matched && r.product).length;
    const unmatchedCount = rows.length - matchedCount;

    this.pasteSummaryBar.style.display = 'flex';
    this.pasteMatchedCount.textContent = String(matchedCount);
    this.pasteUnmatchedBadge.style.display = unmatchedCount > 0 ? 'inline-flex' : 'none';
    this.pasteUnmatchedCount.textContent = String(unmatchedCount);

    if (rows.length === 0) {
      this.pastePreviewContainer.style.display = 'none';
      this.btnConfirmImportPaste.disabled = true;
      return;
    }

    this.pastePreviewContainer.style.display = 'block';
    this.pastePreviewTableBody.innerHTML = rows.map((r, idx) => {
      let catalogCell = '';
      if (r.matched && r.product) {
        catalogCell = `
          <div style="display: flex; justify-content: space-between; gap: 0.4rem; align-items: center;">
            <div>
              <strong>${this.escapeHtml(r.product.name)}</strong>
              <div class="muted-meta">${r.product.code ? `[${this.escapeHtml(r.product.code)}] ` : ''}${this.escapeHtml(window.pastryCalculator.getProductRecipeSummary(r.product))}</div>
            </div>
            <button type="button" class="btn-link btn-paste-reset-row" data-idx="${idx}">Cambiar</button>
          </div>
        `;
      } else {
        const matchOther = window.PasteParser.findProductMatch(r.rawDesc, otherSec, window.pastryStore, r.rawCode);
        if (matchOther) {
          catalogCell = `
            <div style="display: flex; justify-content: space-between; align-items: center; gap: 0.5rem;">
              <span style="font-size: 0.76rem; color: var(--salida-text);">Pertenece a <strong>${otherSec.toUpperCase()}</strong>: ${this.escapeHtml(matchOther.name)}</span>
              <button type="button" class="btn btn-outline btn-sm btn-paste-switch-sector" data-sector="${otherSec}">Cambiar a ${otherSec}</button>
            </div>
          `;
        } else {
          catalogCell = `
            <select class="form-control form-control-sm select-paste-manual" data-idx="${idx}">
              <option value="">⚠️ Asignar producto de ${sec.toUpperCase()}...</option>
              ${targetProds.map(p => `<option value="${p.id}">${p.code ? `[${this.escapeHtml(p.code)}] ` : ''}${this.escapeHtml(p.name)}</option>`).join('')}
            </select>
          `;
        }
      }

      return `
        <tr style="${r.matched ? '' : 'background: #fffbeb;'}">
          <td>
            <input type="number" min="1" class="form-control form-control-sm input-paste-qty" data-idx="${idx}" value="${r.qty}" style="width: 58px; text-align: center;">
          </td>
          <td style="word-break: break-word;">${this.escapeHtml(r.rawDesc)}</td>
          <td>${catalogCell}</td>
          <td class="col-right">
            ${r.matched
              ? `<span class="badge-tag badge-open">✓ Listo</span>`
              : `<span class="badge-tag badge-catering">Pendiente</span>`}
          </td>
        </tr>
      `;
    }).join('');

    this.pastePreviewTableBody.querySelectorAll('.input-paste-qty').forEach(inp => {
      inp.addEventListener('change', () => {
        const idx = parseInt(inp.getAttribute('data-idx'), 10);
        const q = parseInt(inp.value, 10);
        if (this.state.parsedPasteRows[idx] && q > 0) this.state.parsedPasteRows[idx].qty = q;
      });
    });

    this.pastePreviewTableBody.querySelectorAll('.select-paste-manual').forEach(sel => {
      sel.addEventListener('change', () => {
        const idx = parseInt(sel.getAttribute('data-idx'), 10);
        const prod = window.pastryStore.getProductById(sel.value);
        if (this.state.parsedPasteRows[idx]) {
          this.state.parsedPasteRows[idx].product = prod;
          this.state.parsedPasteRows[idx].matched = !!prod;
          this.renderPastePreview();
        }
      });
    });

    this.pastePreviewTableBody.querySelectorAll('.btn-paste-reset-row').forEach(btn => {
      btn.addEventListener('click', () => {
        const idx = parseInt(btn.getAttribute('data-idx'), 10);
        if (this.state.parsedPasteRows[idx]) {
          this.state.parsedPasteRows[idx].product = null;
          this.state.parsedPasteRows[idx].matched = false;
          this.renderPastePreview();
        }
      });
    });

    this.pastePreviewTableBody.querySelectorAll('.btn-paste-switch-sector').forEach(btn => {
      btn.addEventListener('click', () => {
        this.setRadioValue('pasteSector', btn.getAttribute('data-sector'));
        this.updatePasteSectorHint();
        this.handlePasteInputChange();
      });
    });

    this.btnConfirmImportPaste.disabled = matchedCount === 0;
    this.btnConfirmImportPasteText.textContent = matchedCount > 0
      ? `Cargar ${matchedCount} producto(s) a ${sec.toUpperCase()}`
      : 'Sin productos reconocidos';
  },

  handleConfirmImportPaste() {
    const sec = this.getRadioValue('pasteSector', 'catering');
    const dupAction = this.pasteDuplicateActionSelect.value;
    const validItems = this.state.parsedPasteRows
      .filter(r => r.matched && r.product && r.qty > 0)
      .map(r => ({ productId: r.product.id, qty: r.qty }));

    if (validItems.length === 0) return;

    const count = window.pastryStore.bulkImportDemand(this.state.pastingToDateKey, validItems, sec, dupAction);
    this.closeModal(this.modalPasteExcel);
    this.toast(`Se cargaron ${count} producto(s) en ${sec.toUpperCase()}`, 'success');
  },

  /* ====================================================
     MODAL AGREGAR PRODUCTO MANUAL A UN DÍA
  ==================================================== */
  openAddDemandModal(dateKey, defaultSector = 'catering') {
    this.state.addingDemandToDateKey = dateKey;
    this.state.selectedProductToAdd = null;
    this.modalAddDemandTitle.textContent = `Agregar Producto · ${window.DateUtils.formatShort(dateKey)}`;
    this.setRadioValue('addDemandSector', defaultSector);
    this.addDemandSearchInput.value = '';
    this.addDemandQtyInput.value = '10';
    this.addDemandSelectedBox.style.display = 'none';
    this.btnConfirmAddDemand.disabled = true;
    this.renderAddDemandResults();
    this.openModal(this.modalAddDemand);
    setTimeout(() => this.addDemandSearchInput.focus(), 50);
  },

  renderAddDemandResults() {
    const sec = this.getRadioValue('addDemandSector', 'catering');
    const q = window.PasteParser.normalize(this.addDemandSearchInput.value);
    let list = window.pastryStore.getProductsBySector(sec);
    if (q) {
      list = list.filter(p => window.PasteParser.normalize(`${p.code} ${p.name}`).includes(q));
    }

    if (list.length === 0) {
      this.addDemandSearchResults.innerHTML = `<div class="empty-state" style="padding: 1rem;">No se encontraron productos en ${sec.toUpperCase()}.</div>`;
      return;
    }

    this.addDemandSearchResults.innerHTML = list.slice(0, 40).map(p => `
      <div class="quick-search-item ${this.state.selectedProductToAdd?.id === p.id ? 'selected' : ''}" data-id="${p.id}">
        <div>
          <strong>${this.escapeHtml(p.name)}</strong>
          ${p.code ? `<span class="muted-meta"> [${this.escapeHtml(p.code)}]</span>` : ''}
        </div>
        <span class="muted-meta">${this.escapeHtml(window.pastryCalculator.getProductRecipeSummary(p))}</span>
      </div>
    `).join('');

    this.addDemandSearchResults.querySelectorAll('.quick-search-item').forEach(el => {
      el.addEventListener('click', () => {
        const prod = window.pastryStore.getProductById(el.getAttribute('data-id'));
        if (!prod) return;
        this.state.selectedProductToAdd = prod;
        this.addDemandSelectedBox.style.display = 'block';
        this.addDemandSelectedName.textContent = `${prod.code ? `[${prod.code}] ` : ''}${prod.name}`;
        this.addDemandSelectedRecipe.textContent = window.pastryCalculator.getProductRecipeSummary(prod);
        this.btnConfirmAddDemand.disabled = false;
        this.renderAddDemandResults();
      });
    });
  },

  handleConfirmAddDemand() {
    if (!this.state.selectedProductToAdd) return;
    const sec = this.getRadioValue('addDemandSector', 'catering');
    const qty = parseInt(this.addDemandQtyInput.value, 10);
    try {
      window.pastryStore.addDemandToDay(this.state.addingDemandToDateKey, this.state.selectedProductToAdd.id, qty, sec, 'sum');
      this.closeModal(this.modalAddDemand);
      this.toast('Producto agregado a la producción del día', 'success');
    } catch (err) {
      this.toast(err.message, 'error');
    }
  },

  /* ====================================================
     MODAL DESGLOSE DE PEDIDO
  ==================================================== */
  openBreakdownModal(baseId, dateKey) {
    const base = window.pastryStore.getPastryBaseById(baseId);
    const demMap = window.pastryCalculator.calculateDayDemand(dateKey);
    const info = demMap[baseId];
    const fmt = (n) => window.pastryCalculator.formatQty(n);

    this.modalBreakdownTitle.textContent = `Pedido de ${base ? base.name : 'Postre'}`;
    this.modalBreakdownSubtitle.textContent = `Fecha: ${window.DateUtils.formatLong(dateKey)} · Total requerido: ${fmt(info?.requiredQty || 0)} ${base?.unit || ''}`;

    const list = info?.breakdown || [];
    if (list.length === 0) {
      this.modalBreakdownList.innerHTML = `<div class="empty-state">No hay productos consumiendo este postre en esta fecha.</div>`;
    } else {
      this.modalBreakdownList.innerHTML = list.map(b => `
        <div class="breakdown-item">
          <div>
            <strong>${this.escapeHtml(b.productCode ? `[${b.productCode}] ` : '')}${this.escapeHtml(b.productName)}</strong>
            <div class="muted-meta">
              ${b.qtyCatering > 0 ? `Catering: ${b.qtyCatering} ` : ''}
              ${b.qtySalida > 0 ? `Salida: ${b.qtySalida} ` : ''}
              · Consume ${fmt(b.perUnit)} por unidad
            </div>
          </div>
          <strong style="color: var(--primary-text); font-size: 0.95rem;">${fmt(b.neededTotal)} ${this.escapeHtml(base?.unit || '')}</strong>
        </div>
      `).join('');
    }
    this.openModal(this.modalBreakdown);
  },

  /* ====================================================
     MODALES ADMIN: PRODUCTO Y POSTRE BASE
  ==================================================== */
  openProductModal(prodId = null) {
    const prod = prodId ? window.pastryStore.getProductById(prodId) : null;
    this.modalProductFormTitle.textContent = prod ? 'Editar Producto' : 'Nuevo Producto';
    this.productFormId.value = prod ? prod.id : '';
    this.productFormCode.value = prod ? (prod.code || '') : '';
    this.productFormSector.value = prod ? prod.sector : 'catering';
    this.productFormName.value = prod ? prod.name : '';

    this.recipeRowsContainer.innerHTML = '';
    if (prod && prod.recipe && prod.recipe.length > 0) {
      prod.recipe.forEach(r => this.addRecipeRow(r.baseId, r.qty));
    } else {
      this.addRecipeRow();
    }
    this.openModal(this.modalProductForm);
  },

  addRecipeRow(selectedBaseId = '', qty = 1) {
    const bases = window.pastryStore.getPastryBases();
    const row = document.createElement('div');
    row.className = 'recipe-row';
    row.innerHTML = `
      <select class="form-control form-control-sm recipe-base-select" required>
        ${bases.map(b => `<option value="${b.id}" ${b.id === selectedBaseId ? 'selected' : ''}>${this.escapeHtml(b.name)} (${this.escapeHtml(b.unit)})</option>`).join('')}
      </select>
      <input type="number" min="0.01" step="any" class="form-control form-control-sm recipe-qty-input" value="${qty}" required>
      <button type="button" class="btn-icon-only danger btn-remove-recipe-row" title="Quitar">✕</button>
    `;
    row.querySelector('.btn-remove-recipe-row').addEventListener('click', () => {
      if (this.recipeRowsContainer.children.length > 1) row.remove();
    });
    this.recipeRowsContainer.appendChild(row);
  },

  handleSaveProduct(e) {
    e.preventDefault();
    const id = this.productFormId.value;
    const recipe = [];
    this.recipeRowsContainer.querySelectorAll('.recipe-row').forEach(row => {
      const baseId = row.querySelector('.recipe-base-select').value;
      const qty = parseFloat(row.querySelector('.recipe-qty-input').value);
      if (baseId && qty > 0) recipe.push({ baseId, qty });
    });

    if (recipe.length === 0) {
      this.toast('Asociá al menos un postre base a la receta.', 'error');
      return;
    }

    const payload = {
      code: this.productFormCode.value.trim(),
      sector: this.productFormSector.value,
      name: this.productFormName.value.trim(),
      recipe
    };

    try {
      if (id) {
        window.pastryStore.updateProduct(id, payload);
        this.toast('Producto actualizado', 'success');
      } else {
        window.pastryStore.addProduct(payload);
        this.toast('Producto creado', 'success');
      }
      this.closeModal(this.modalProductForm);
    } catch (err) {
      this.toast(err.message, 'error');
    }
  },

  openBaseModal(baseId = null) {
    const base = baseId ? window.pastryStore.getPastryBaseById(baseId) : null;
    this.modalBaseFormTitle.textContent = base ? 'Editar Postre Base' : 'Nuevo Postre Base';
    this.baseFormId.value = base ? base.id : '';
    this.baseFormName.value = base ? base.name : '';
    this.baseFormCategory.value = base ? (base.category || 'Tartas') : 'Tartas';
    this.baseFormUnit.value = base ? (base.unit || 'porciones') : 'porciones';
    this.baseFormMinStock.value = base ? (base.minStock || 0) : 15;
    this.openModal(this.modalBaseForm);
  },

  handleSaveBase(e) {
    e.preventDefault();
    const id = this.baseFormId.value;
    const payload = {
      name: this.baseFormName.value.trim(),
      category: this.baseFormCategory.value.trim() || 'General',
      unit: this.baseFormUnit.value,
      minStock: parseFloat(this.baseFormMinStock.value) || 0
    };

    try {
      if (id) {
        window.pastryStore.updatePastryBase(id, payload);
        this.toast('Postre base actualizado', 'success');
      } else {
        window.pastryStore.addPastryBase(payload);
        this.toast('Postre base agregado', 'success');
      }
      this.closeModal(this.modalBaseForm);
    } catch (err) {
      this.toast(err.message, 'error');
    }
  },

  /* ====================================================
     MODAL CONFIGURACIÓN, FIREBASE Y RESPALDOS
  ==================================================== */
  openSettingsModal() {
    const settings = window.pastryStore.getSettings();
    const { config } = window.FirebaseConfigManager.getConfig();
    this.settingsPlantName.value = settings.plantName || 'Stock de Pastelería';
    this.settingsNewPin.value = '';
    this.firebaseConfigTextarea.value = config ? JSON.stringify(config, null, 2) : '';
    this.updateSyncBadge(window.storageAdapter.getStatus());
    this.openModal(this.modalSettings);
  },

  async handleConnectFirebase() {
    try {
      const parsed = window.FirebaseConfigManager.parseConfigInput(this.firebaseConfigTextarea.value);
      window.FirebaseConfigManager.saveLocalConfig(parsed);
      const ok = await window.pastryStore.initCloudSync();
      if (ok) {
        this.toast('Conectado en tiempo real con Firebase Firestore', 'success');
      } else {
        this.toast('No se pudo conectar. Verificá las credenciales y conexión a internet.', 'error');
      }
    } catch (err) {
      this.toast(err.message, 'error');
    }
  },

  handleDisconnectFirebase() {
    window.FirebaseConfigManager.clearLocalConfig();
    window.storageAdapter.detachListeners();
    window.storageAdapter.mode = 'local';
    window.storageAdapter.projectId = null;
    window.storageAdapter.notifyStatus();
    this.firebaseConfigTextarea.value = '';
    this.toast('Desconectado de la nube. Trabajando en Modo Local.');
  },

  handleSaveGeneralSettings() {
    const plantName = this.settingsPlantName.value.trim() || 'Stock de Pastelería';
    const newPin = this.settingsNewPin.value.trim();
    const partial = { plantName };

    if (newPin) {
      if (!/^\d{4,8}$/.test(newPin)) {
        this.toast('El PIN debe tener entre 4 y 8 números.', 'error');
        return;
      }
      partial.supervisorPin = newPin;
    }

    window.pastryStore.updateSettings(partial);
    this.settingsNewPin.value = '';
    this.toast('Configuración guardada', 'success');
  },

  handleExportJSON() {
    const dataStr = window.pastryStore.exportJSON();
    const blob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `respaldo_pasteleria_${window.DateUtils.getTodayKey()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    this.toast('Respaldo JSON descargado', 'success');
  },

  handleImportJSON(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const res = window.pastryStore.importJSON(reader.result);
      if (res.success) {
        this.toast('Respaldo importado correctamente', 'success');
        this.closeModal(this.modalSettings);
      } else {
        this.toast(`Error al importar: ${res.error}`, 'error');
      }
      e.target.value = '';
    };
    reader.readAsText(file);
  },

  /* ====================================================
     IMPRESIÓN
  ==================================================== */
  handlePrintDaily() {
    document.body.classList.remove('printing-weekly');
    const settings = window.pastryStore.getSettings();
    this.printTitleHeading.textContent = `${settings.plantName || 'Stock de Pastelería'} · Hoja Diaria`;
    this.printSubtitleHeading.textContent = `Fecha de producción: ${window.DateUtils.formatLong(this.state.selectedDate)}`;
    this.printDateStamp.textContent = `Emitido: ${new Date().toLocaleString('es-AR')}`;
    window.print();
  },

  handlePrintWeekly() {
    const week = window.pastryCalculator.getWeeklyProjection(this.state.weekReferenceDate);
    const selectedAny = week.days.some(d => this.state.printSelectedDays[d.dateKey]) || this.state.printWeeklySummary;
    if (!selectedAny) {
      this.toast('Marcá al menos un día o el Resumen Semanal para imprimir.', 'error');
      return;
    }

    const prevFilter = this.state.weekDayFilter;
    if (prevFilter !== 'todos') {
      this.state.weekDayFilter = 'todos';
      this.renderWeeklyView();
    }

    document.body.classList.add('printing-weekly');
    const settings = window.pastryStore.getSettings();
    this.printTitleHeading.textContent = `${settings.plantName || 'Stock de Pastelería'} · Planificación Semanal`;
    this.printSubtitleHeading.textContent = `Semana del ${week.weekRangeLabel}`;
    this.printDateStamp.textContent = `Emitido: ${new Date().toLocaleString('es-AR')}`;
    window.print();
    document.body.classList.remove('printing-weekly');

    if (prevFilter !== 'todos') {
      this.state.weekDayFilter = prevFilter;
      this.renderWeeklyView();
    }
  },

  /* ====================================================
     UTILIDADES DE UI
  ==================================================== */
  openModal(el) {
    if (!el) return;
    el.classList.add('open');
    el.setAttribute('aria-hidden', 'false');
  },

  closeModal(el) {
    if (!el) return;
    el.classList.remove('open');
    el.setAttribute('aria-hidden', 'true');
  },

  getRadioValue(name, fallback = '') {
    const checked = document.querySelector(`input[name="${name}"]:checked`);
    return checked ? checked.value : fallback;
  },

  setRadioValue(name, value) {
    const target = document.querySelector(`input[name="${name}"][value="${value}"]`);
    if (target) target.checked = true;
  },

  escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  },

  toast(message, type = 'info') {
    const el = document.createElement('div');
    el.className = `toast ${type === 'success' ? 'toast-success' : type === 'error' ? 'toast-error' : ''}`;
    el.textContent = message;
    this.toastContainer.appendChild(el);
    setTimeout(() => el.remove(), 3400);
  }
};

window.App = App;
