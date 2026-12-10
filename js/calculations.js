/**
 * calculations.js - Motor matemático de Pastelería
 * Calcula arrastre real del día anterior (o último día trabajado), desvíos de conteo,
 * requerimientos por receta (Catering + Salida), faltantes a producir y proyección semanal.
 */

class PastryCalculator {
  constructor(store) {
    this.store = store;
  }

  roundQty(val) {
    if (val === null || val === undefined || isNaN(val)) return 0;
    return Math.round((Number(val) + Number.EPSILON) * 100) / 100;
  }

  formatQty(val) {
    const num = this.roundQty(val);
    return Number.isInteger(num) ? String(num) : num.toFixed(2).replace(/\.?0+$/, '');
  }

  /**
   * Calcula los requerimientos de postres base para una fecha puntual (YYYY-MM-DD)
   */
  calculateDayDemand(dateKey) {
    const rec = this.store.getDayRecord(dateKey);
    const bases = this.store.getPastryBases();
    const result = {};

    bases.forEach(b => {
      result[b.id] = {
        baseId: b.id,
        name: b.name,
        requiredQty: 0,
        reqCatering: 0,
        reqSalida: 0,
        breakdown: []
      };
    });

    (rec.demand || []).forEach(item => {
      const prod = this.store.getProductById(item.productId);
      if (!prod || !Array.isArray(prod.recipe)) return;

      const qtyCat = Number(item.qtyCatering || 0);
      const qtySal = Number(item.qtySalida || 0);
      const totalProdQty = Number(item.qty || (qtyCat + qtySal));
      if (totalProdQty <= 0) return;

      prod.recipe.forEach(r => {
        const target = result[r.baseId];
        if (!target) return;
        const perUnit = Number(r.qty || 0);
        if (perUnit <= 0) return;

        const neededTotal = this.roundQty(totalProdQty * perUnit);
        const neededCat = this.roundQty(qtyCat * perUnit);
        const neededSal = this.roundQty(qtySal * perUnit);

        target.requiredQty = this.roundQty(target.requiredQty + neededTotal);
        target.reqCatering = this.roundQty(target.reqCatering + neededCat);
        target.reqSalida = this.roundQty(target.reqSalida + neededSal);
        target.breakdown.push({
          productId: prod.id,
          productCode: prod.code || '',
          productName: prod.name,
          sector: prod.sector,
          productQty: totalProdQty,
          qtyCatering: qtyCat,
          qtySalida: qtySal,
          perUnit: this.roundQty(perUnit),
          neededTotal
        });
      });
    });

    return result;
  }

  /**
   * Obtiene el saldo de cierre arrastrado desde el último día con actividad anterior a targetDateKey
   */
  getPreviousClosingMap(targetDateKey) {
    const bases = this.store.getPastryBases();
    const prevDates = this.store.getAllRecordedDateKeys().filter(dk => dk < targetDateKey);

    const stateByBase = {};
    bases.forEach(b => {
      stateByBase[b.id] = {
        amount: 0,
        dateKey: null,
        source: 'sin_registro' // 'cierre_fisico' | 'proyectado' | 'sin_registro'
      };
    });

    prevDates.forEach(dk => {
      const rec = this.store.getDayRecord(dk);
      const demandMap = this.calculateDayDemand(dk);

      bases.forEach(b => {
        const entry = rec.stockEntries ? rec.stockEntries[b.id] : null;
        const req = demandMap[b.id]?.requiredQty || 0;
        const prev = stateByBase[b.id];

        const hasClosing = entry && entry.closingStock !== null && entry.closingStock !== undefined;
        const hasOpening = entry && entry.openingStock !== null && entry.openingStock !== undefined;
        const produced = entry ? Number(entry.producedQty || 0) : 0;

        if (hasClosing) {
          stateByBase[b.id] = {
            amount: this.roundQty(entry.closingStock),
            dateKey: dk,
            source: 'cierre_fisico'
          };
        } else if (hasOpening || produced > 0 || req > 0) {
          const baseStart = hasOpening ? Number(entry.openingStock) : prev.amount;
          const avail = this.roundQty(baseStart + produced);
          const remaining = Math.max(0, this.roundQty(avail - req));
          stateByBase[b.id] = {
            amount: remaining,
            dateKey: dk,
            source: 'proyectado'
          };
        }
      });
    });

    return stateByBase;
  }

  /**
   * Reporte completo del Tablero Diario para una fecha (YYYY-MM-DD)
   */
  getDailyBoardReport(dateKey) {
    const rec = this.store.getDayRecord(dateKey);
    const bases = this.store.getPastryBases();
    const demandMap = this.calculateDayDemand(dateKey);
    const prevMap = this.getPreviousClosingMap(dateKey);

    const rows = bases.map(base => {
      const entry = rec.stockEntries ? rec.stockEntries[base.id] : null;
      const prev = prevMap[base.id] || { amount: 0, dateKey: null, source: 'sin_registro' };
      const dem = demandMap[base.id] || { requiredQty: 0, reqCatering: 0, reqSalida: 0, breakdown: [] };

      const hasPhysicalOpening = entry && entry.openingStock !== null && entry.openingStock !== undefined;
      const openingStock = hasPhysicalOpening ? this.roundQty(entry.openingStock) : this.roundQty(prev.amount);
      const producedQty = entry ? this.roundQty(entry.producedQty || 0) : 0;
      const availableStock = this.roundQty(openingStock + producedQty);

      const requiredQty = this.roundQty(dem.requiredQty);
      const balance = this.roundQty(availableStock - requiredQty);
      const toProduce = balance < 0 ? this.roundQty(Math.abs(balance)) : 0;
      const projectedClosing = Math.max(0, balance);

      const hasPhysicalClosing = entry && entry.closingStock !== null && entry.closingStock !== undefined;
      const effectiveClosing = hasPhysicalClosing ? this.roundQty(entry.closingStock) : projectedClosing;

      const deviation = (hasPhysicalOpening && prev.dateKey)
        ? this.roundQty(openingStock - prev.amount)
        : 0;

      const minStock = this.roundQty(base.minStock || 0);
      const isLowStock = toProduce === 0 && minStock > 0 && effectiveClosing < minStock;

      return {
        baseId: base.id,
        name: base.name,
        category: base.category || 'General',
        unit: base.unit || 'porciones',
        minStock,
        prevStock: this.roundQty(prev.amount),
        prevDateKey: prev.dateKey,
        prevSource: prev.source,
        hasPhysicalOpening,
        openingStock,
        producedQty,
        availableStock,
        requiredQty,
        reqCatering: this.roundQty(dem.reqCatering),
        reqSalida: this.roundQty(dem.reqSalida),
        breakdown: dem.breakdown,
        balance,
        toProduce,
        isShortage: toProduce > 0,
        projectedClosing,
        hasPhysicalClosing,
        closingStock: effectiveClosing,
        deviation,
        isLowStock,
        note: entry?.note || '',
        updatedBy: entry?.updatedBy || '',
        updatedAt: entry?.updatedAt || null
      };
    });

    const totalRequired = this.roundQty(rows.reduce((acc, r) => acc + r.requiredQty, 0));
    const totalAvailable = this.roundQty(rows.reduce((acc, r) => acc + r.availableStock, 0));
    const totalToProduce = this.roundQty(rows.reduce((acc, r) => acc + r.toProduce, 0));
    const shortagesCount = rows.filter(r => r.isShortage).length;
    const countedTodayCount = rows.filter(r => r.hasPhysicalOpening).length;
    const deviationsCount = rows.filter(r => r.deviation !== 0).length;
    const totalCateringUnits = (rec.demand || []).reduce((acc, d) => acc + (d.qtyCatering || 0), 0);
    const totalSalidaUnits = (rec.demand || []).reduce((acc, d) => acc + (d.qtySalida || 0), 0);

    // Última hora de actualización del día
    let lastUpdatedAt = rec.closedAt || null;
    rows.forEach(r => {
      if (r.updatedAt && (!lastUpdatedAt || r.updatedAt > lastUpdatedAt)) {
        lastUpdatedAt = r.updatedAt;
      }
    });

    return {
      dateKey,
      status: rec.status || 'abierto',
      closedAt: rec.closedAt || null,
      closedBy: rec.closedBy || '',
      demandList: rec.demand || [],
      rows,
      summary: {
        totalBases: rows.length,
        totalRequired,
        totalAvailable,
        totalToProduce,
        shortagesCount,
        countedTodayCount,
        deviationsCount,
        totalCateringUnits,
        totalSalidaUnits,
        lastUpdatedAt
      }
    };
  }

  /**
   * Proyección semanal de Lunes a Domingo con fechas reales, acumulando stock día a día
   */
  getWeeklyProjection(referenceDateKey) {
    const weekDays = window.DateUtils.getWeekDates(referenceDateKey);
    const bases = this.store.getPastryBases();
    const mondayKey = weekDays[0].dateKey;
    const prevBeforeMonday = this.getPreviousClosingMap(mondayKey);

    const runningStock = {};
    bases.forEach(b => {
      runningStock[b.id] = this.roundQty(prevBeforeMonday[b.id]?.amount || 0);
    });

    const weeklyTotals = {};
    bases.forEach(b => {
      weeklyTotals[b.id] = {
        baseId: b.id,
        name: b.name,
        category: b.category,
        unit: b.unit,
        startWeekStock: runningStock[b.id],
        totalRequired: 0,
        totalProduced: 0,
        endWeekBalance: runningStock[b.id]
      };
    });

    const days = weekDays.map(wd => {
      const rec = this.store.getDayRecord(wd.dateKey);
      const demMap = this.calculateDayDemand(wd.dateKey);

      const baseRows = [];
      let totalReqDay = 0;
      let shortagesCount = 0;

      bases.forEach(b => {
        const entry = rec.stockEntries ? rec.stockEntries[b.id] : null;
        const hasPhysicalOpening = entry && entry.openingStock !== null && entry.openingStock !== undefined;
        const hasPhysicalClosing = entry && entry.closingStock !== null && entry.closingStock !== undefined;
        const produced = entry ? this.roundQty(entry.producedQty || 0) : 0;
        const req = this.roundQty(demMap[b.id]?.requiredQty || 0);

        const startStock = hasPhysicalOpening ? this.roundQty(entry.openingStock) : this.roundQty(runningStock[b.id]);
        const avail = this.roundQty(startStock + produced);
        const remaining = this.roundQty(avail - req);
        const isShortage = remaining < 0;

        totalReqDay = this.roundQty(totalReqDay + req);
        if (isShortage && req > 0) shortagesCount++;

        weeklyTotals[b.id].totalRequired = this.roundQty(weeklyTotals[b.id].totalRequired + req);
        weeklyTotals[b.id].totalProduced = this.roundQty(weeklyTotals[b.id].totalProduced + produced);

        baseRows.push({
          baseId: b.id,
          name: b.name,
          unit: b.unit,
          startStock,
          hasPhysicalOpening,
          produced,
          required: req,
          remaining,
          isShortage,
          toProduce: isShortage ? this.roundQty(Math.abs(remaining)) : 0,
          breakdown: demMap[b.id]?.breakdown || []
        });

        // Arrastre al siguiente día de la semana
        if (hasPhysicalClosing) {
          runningStock[b.id] = this.roundQty(entry.closingStock);
        } else {
          runningStock[b.id] = remaining;
        }
      });

      return {
        ...wd,
        status: rec.status || 'abierto',
        demand: rec.demand || [],
        totalReqDay,
        shortagesCount,
        bases: baseRows
      };
    });

    const summaryRows = bases.map(b => {
      const item = weeklyTotals[b.id];
      const finalBal = this.roundQty(runningStock[b.id]);
      return {
        ...item,
        endWeekBalance: finalBal,
        toProduceWeek: finalBal < 0 ? this.roundQty(Math.abs(finalBal)) : 0,
        isShortage: finalBal < 0
      };
    });

    return {
      weekRangeLabel: `${weekDays[0].shortDate} al ${weekDays[6].shortDate}`,
      mondayKey,
      days,
      summaryRows
    };
  }

  /**
   * Listado resumido de fechas con actividad para el Historial Diario
   */
  getHistorySummaryList() {
    const dates = this.store.getAllRecordedDateKeys().slice().reverse();
    return dates.map(dk => {
      const board = this.getDailyBoardReport(dk);
      return {
        dateKey: dk,
        dateLong: window.DateUtils.formatLong(dk),
        dateShort: window.DateUtils.formatShort(dk),
        status: board.status,
        closedBy: board.closedBy,
        totalRequired: board.summary.totalRequired,
        totalToProduce: board.summary.totalToProduce,
        shortagesCount: board.summary.shortagesCount,
        countedTodayCount: board.summary.countedTodayCount,
        deviationsCount: board.summary.deviationsCount,
        demandProductsCount: board.demandList.length
      };
    });
  }

  getProductRecipeSummary(product) {
    if (!product || !Array.isArray(product.recipe) || product.recipe.length === 0) {
      return 'Sin postre base asociado';
    }
    return product.recipe
      .map(r => {
        const base = this.store.getPastryBaseById(r.baseId);
        const name = base ? base.name : 'Base desconocida';
        return `${this.formatQty(r.qty)}x ${name}`;
      })
      .join(', ');
  }
}

window.pastryCalculator = new PastryCalculator(window.pastryStore);
