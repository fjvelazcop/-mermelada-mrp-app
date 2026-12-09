import {
  DEFAULT_SHEET_YIELD_PERCENT,
  calculateIngredientMassKg,
  calculateMarmitaPresentationUnits,
  calculateMermaKg,
  calculateObtainedUnits,
  calculateObtainedUnitsFromIngredients,
  calculatePackagingEstimate,
  calculatePresentationsEstimate,
  calculateRemainingKgUnits,
  calculateSheetAggregates,
  calculateSheetMerma,
  calculateSheetMatrixTotals,
  calculateTotalKgFromIngredients,
  describeTotalKgCalculation,
  hasCapturedPresentationUnits,
  kgRemainingForPresentation,
  normalizePresentationUnits,
  reconcileSheet,
  requiresManualPresentationUnits,
  resolveMarmitaUnits,
  sumPresentationUnits,
} from './manual-sheet-calculations';

describe('manual sheet calculations', () => {
  describe('calculateIngredientMassKg', () => {
    it('adds kilos and converts chemical grams to kilos', () => {
      expect(
        calculateIngredientMassKg({
          guavaKg: 60,
          sugarKg: 52,
          starchKg: 1,
          chemicalG: 520,
          acidG: 240,
        })
      ).toBe(113.76);
    });

    it('ignores missing or negative values', () => {
      expect(
        calculateIngredientMassKg({
          guavaKg: -5,
          sugarKg: 10,
          starchKg: 0,
          chemicalG: Number.NaN,
          acidG: 0,
        })
      ).toBe(10);
    });
  });

  describe('merma', () => {
    const inputs = {
      guavaKg: 60,
      sugarKg: 40,
      starchKg: 1,
      chemicalG: 500,
      acidG: 200,
      // Gasoil/agua is process consumption and must not enter the mass balance.
      waterGasOil: 40,
    };

    it('is ingredient mass minus captured kilos', () => {
      expect(calculateMermaKg(101.7, 90)).toBe(11.7);
      expect(calculateSheetMerma({...inputs, totalKg: 90})).toBe(11.7);
    });

    it('never includes gasoil/agua in the mass or merma', () => {
      expect(calculateIngredientMassKg(inputs)).toBe(101.7);
      expect(calculateSheetMerma({...inputs, totalKg: 101.7})).toBe(0);
    });

    it('clamps negative balances to zero', () => {
      expect(calculateMermaKg(100, 120)).toBe(0);
    });
  });

  describe('calculateTotalKgFromIngredients', () => {
    it('applies the configured yield to the ingredient mass', () => {
      expect(
        calculateTotalKgFromIngredients(
          {
            guavaKg: 60,
            sugarKg: 52,
            starchKg: 0,
            chemicalG: 520,
            acidG: 240,
          },
          88.6
        )
      ).toBe(99.91);
    });

    it('uses the BOM default when the yield is missing', () => {
      const input = {
        guavaKg: 10,
        sugarKg: 10,
        starchKg: 0,
        chemicalG: 0,
        acidG: 0,
      };
      expect(calculateTotalKgFromIngredients(input, 0)).toBe(
        Number((20 * (DEFAULT_SHEET_YIELD_PERCENT / 100)).toFixed(2))
      );
    });

    it('derives units from ingredients, yield and presentation', () => {
      expect(
        calculateObtainedUnitsFromIngredients(
          {
            guavaKg: 60,
            sugarKg: 52,
            starchKg: 0,
            chemicalG: 520,
            acidG: 240,
          },
          88.6,
          20
        )
      ).toBe(5);
    });
  });

  describe('describeTotalKgCalculation', () => {
    it('explica la diferencia entre kilos estimados, capturados y merma', () => {
      const breakdown = describeTotalKgCalculation(
        {
          guavaKg: 381.18,
          sugarKg: 200,
          starchKg: 25,
          chemicalG: 250,
          acidG: 250,
        },
        88.6,
        466.57
      );

      expect(breakdown.lines.map((line) => line.kg)).toEqual([
        381.18, 200, 25, 0.25, 0.25,
      ]);
      expect(breakdown.ingredientKg).toBe(606.68);
      expect(breakdown.estimatedKg).toBe(537.52);
      expect(breakdown.capturedKg).toBe(466.57);
      expect(breakdown.isManual).toBe(true);
      expect(breakdown.mermaKg).toBe(140.11);
    });

    it('alinea isManual con la señal manual del formulario', () => {
      const input = {
        guavaKg: 100,
        sugarKg: 0,
        starchKg: 0,
        chemicalG: 0,
        acidG: 0,
      };
      const overridden = describeTotalKgCalculation(input, 88.6, 88.6, true);
      expect(overridden.estimatedKg).toBe(88.6);
      expect(overridden.capturedKg).toBe(88.6);
      expect(overridden.isManual).toBe(true);
      expect(describeTotalKgCalculation(input, 88.6, 88.6, false).isManual).toBe(false);
      expect(describeTotalKgCalculation(input, 88.6, 88.6).isManual).toBe(false);
    });

    it('marca los kilos derivados de envases cuando no hay insumos', () => {
      const empty = {
        guavaKg: 0,
        sugarKg: 0,
        starchKg: 0,
        chemicalG: 0,
        acidG: 0,
      };
      const breakdown = describeTotalKgCalculation(empty, 88.6, 110, false, 110);

      expect(breakdown.estimatedKg).toBe(0);
      expect(breakdown.capturedKg).toBe(110);
      expect(breakdown.unitsKg).toBe(110);
      expect(breakdown.isFromUnits).toBe(true);
      expect(breakdown.isManual).toBe(false);
      expect(breakdown.mermaKg).toBe(0);
    });
  });

  describe('calculateObtainedUnits', () => {
    it('derives units from kilos totales and presentation', () => {
      expect(calculateObtainedUnits(120, 20)).toBe(6);
      expect(calculateObtainedUnits(7, 20)).toBe(0.35);
    });

    it('returns zero for missing or invalid inputs', () => {
      expect(calculateObtainedUnits(0, 20)).toBe(0);
      expect(calculateObtainedUnits(-5, 20)).toBe(0);
      expect(calculateObtainedUnits(10, 0)).toBe(0);
      expect(calculateObtainedUnits(Number.NaN, 20)).toBe(0);
    });
  });

  describe('resolveMarmitaUnits', () => {
    const galon = {id: 'galon5', presentationKg: 5};
    const manualGalon = [{presentationId: 'galon5', units: 77}];

    it('deriva las unidades desde kilos cuando no hay captura manual', () => {
      expect(
        resolveMarmitaUnits({
          totalKg: 487.35,
          presentations: [galon],
          presentationUnits: [{presentationId: 'galon5', units: 999}],
        })
      ).toBe(97.47);
    });

    it('respeta las unidades capturadas con una sola presentación', () => {
      expect(
        resolveMarmitaUnits({
          totalKg: 487.35,
          presentations: [galon],
          presentationUnits: manualGalon,
          preferManualUnits: true,
        })
      ).toBe(77);
    });

    it('aplica explícitamente el cálculo por kilos cuando se solicita', () => {
      expect(
        resolveMarmitaUnits({
          totalKg: 487.35,
          presentations: [galon],
          presentationUnits: manualGalon,
          preferManualUnits: false,
        })
      ).toBe(97.47);
    });

    it('con varias presentaciones siempre suma la captura manual', () => {
      expect(
        resolveMarmitaUnits({
          totalKg: 466.57,
          presentations: [
            {id: 'frasco300', presentationKg: 0.3},
            {id: 'cunete', presentationKg: 20},
          ],
          presentationUnits: [
            {presentationId: 'frasco300', units: 1},
            {presentationId: 'cunete', units: 19},
          ],
          preferManualUnits: false,
        })
      ).toBe(20);
    });
  });

  describe('calculatePackagingEstimate', () => {
    it('calculates each product independently when both are used', () => {
      const estimate = calculatePackagingEstimate(200, 20, 6, 4);

      expect(estimate.estimatedUnits).toBe(10);
      expect(estimate.assignedUnits).toBe(10);
      expect(estimate.difference).toBe(0);
      expect(estimate.cunetesKg).toBe(120);
      expect(estimate.cajasKg).toBe(80);
    });

    it('works with a single product', () => {
      const estimate = calculatePackagingEstimate(200, 20, 10, 0);

      expect(estimate.assignedUnits).toBe(10);
      expect(estimate.difference).toBe(0);
      expect(estimate.cajasKg).toBe(0);
    });

    it('reports missing units when the packaging assignment is short', () => {
      const estimate = calculatePackagingEstimate(200, 20, 1, 0);

      expect(estimate.missingUnits).toBe(9);
      expect(estimate.excessUnits).toBe(0);
    });

    it('reports excess units across several products', () => {
      const estimate = calculatePackagingEstimate(200, 20, 8, 3);

      expect(estimate.excessUnits).toBe(1);
      expect(estimate.missingUnits).toBe(0);
    });

    it('does not estimate units without a valid presentation', () => {
      const estimate = calculatePackagingEstimate(200, 0, 3, 2);

      expect(estimate.estimatedUnits).toBe(0);
      expect(estimate.assignedUnits).toBe(5);
      expect(estimate.excessUnits).toBe(5);
    });
  });

  describe('multiple presentations', () => {
    const lines = [
      { id: 'p250', presentationKg: 0.25 },
      { id: 'g5', presentationKg: 5 },
    ];

    it('requires manual units only when more than one presentation exists', () => {
      expect(requiresManualPresentationUnits([lines[0]])).toBe(false);
      expect(requiresManualPresentationUnits(lines)).toBe(true);
      expect(requiresManualPresentationUnits([])).toBe(false);
    });

    it('calculates a single presentation automatically from kilos', () => {
      expect(
        calculateMarmitaPresentationUnits(10, [lines[0]], [
          { presentationId: 'p250', units: 999 },
        ])
      ).toEqual([{ presentationId: 'p250', units: 40 }]);
    });

    it('keeps the manual distribution for several presentations', () => {
      const units = calculateMarmitaPresentationUnits(10, lines, [
        { presentationId: 'p250', units: 12 },
        { presentationId: 'g5', units: 1.4 },
      ]);

      expect(units).toEqual([
        { presentationId: 'p250', units: 12 },
        { presentationId: 'g5', units: 1.4 },
      ]);
      expect(sumPresentationUnits(units)).toBe(13.4);
    });

    it('fills missing presentations with zero and discards unknown ids', () => {
      expect(
        normalizePresentationUnits(
          [
            { presentationId: 'g5', units: 2 },
            { presentationId: 'unknown', units: 7 },
            { presentationId: 'g5', units: -1 },
          ],
          lines
        )
      ).toEqual([
        { presentationId: 'p250', units: 0 },
        { presentationId: 'g5', units: 0 },
      ]);
    });

    it('summarises assigned kilos per presentation against captured kilos', () => {
      const estimate = calculatePresentationsEstimate(20, [
        { id: 'p250', presentationKg: 0.25, units: 40 },
        { id: 'g5', presentationKg: 5, units: 2 },
      ]);

      expect(estimate).toHaveLength(2);
      expect(estimate[0].assignedKg).toBe(10);
      expect(estimate[1].assignedKg).toBe(10);
      expect(estimate.reduce((sum, line) => sum + line.assignedKg, 0)).toBe(20);
      expect(estimate[0].estimatedUnits).toBe(80);
      expect(estimate[0].missingUnits).toBe(40);
    });
  });

  describe('marmita × presentation matrix', () => {
    it('totals every marmita, presentation column and the whole sheet', () => {
      const totals = calculateSheetMatrixTotals(
        [
          {
            number: 1,
            totalKg: 200,
            presentationUnits: [
              { presentationId: 'cunete', units: 10 },
              { presentationId: 'p250', units: 0 },
            ],
          },
          {
            number: 2,
            totalKg: 10,
            presentationUnits: [
              { presentationId: 'cunete', units: 0 },
              { presentationId: 'p250', units: 40 },
            ],
          },
          {
            number: 3,
            totalKg: 0,
            presentationUnits: [
              { presentationId: 'cunete', units: 0 },
              { presentationId: 'p250', units: 0 },
            ],
          },
        ],
        [
          { id: 'cunete', presentationKg: 20 },
          { id: 'p250', presentationKg: 0.25 },
        ]
      );

      expect(totals.marmitas).toHaveLength(3);
      expect(totals.marmitas[0].units).toBe(10);
      expect(totals.marmitas[0].assignedKg).toBe(200);
      expect(totals.marmitas[0].differenceKg).toBe(0);
      expect(totals.marmitas[1].units).toBe(40);
      expect(totals.marmitas[1].assignedKg).toBe(10);
      expect(totals.marmitas[1].cells[1].assignedKg).toBe(10);
      expect(totals.presentations[0].units).toBe(10);
      expect(totals.presentations[0].assignedKg).toBe(200);
      expect(totals.presentations[1].units).toBe(40);
      expect(totals.presentations[1].assignedKg).toBe(10);
      expect(totals.presentations[1].unitsByMarmita).toEqual([
        { number: 1, units: 0 },
        { number: 2, units: 40 },
        { number: 3, units: 0 },
      ]);
      expect(totals.totalUnits).toBe(50);
      expect(totals.assignedKg).toBe(210);
    });

    it('reports missing and excess kilos per marmita', () => {
      const totals = calculateSheetMatrixTotals(
        [
          {
            number: 1,
            totalKg: 100,
            presentationUnits: [{ presentationId: 'p250', units: 200 }],
          },
          {
            number: 2,
            totalKg: 100,
            presentationUnits: [{ presentationId: 'p250', units: 800 }],
          },
        ],
        [{ id: 'p250', presentationKg: 0.25 }]
      );

      expect(totals.marmitas[0].assignedKg).toBe(50);
      expect(totals.marmitas[0].missingKg).toBe(50);
      expect(totals.marmitas[0].excessKg).toBe(0);
      expect(totals.marmitas[1].assignedKg).toBe(200);
      expect(totals.marmitas[1].excessKg).toBe(100);
      expect(totals.marmitas[1].missingKg).toBe(0);
    });

    it('falls back to the derived units on legacy single-presentation rows', () => {
      const totals = calculateSheetMatrixTotals(
        [{ number: 1, totalKg: 100, obtainedUnits: 5 }],
        [{ id: 'cunete', presentationKg: 20 }]
      );

      expect(totals.marmitas[0].units).toBe(5);
      expect(totals.marmitas[0].assignedKg).toBe(100);
      expect(totals.presentations[0].units).toBe(5);
      expect(totals.totalUnits).toBe(5);
      expect(totals.assignedKg).toBe(100);
    });

    it('ignores unknown presentation ids and negative units', () => {
      const totals = calculateSheetMatrixTotals(
        [
          {
            number: 1,
            totalKg: 0,
            presentationUnits: [
              { presentationId: 'unknown', units: 9 },
              { presentationId: 'cunete', units: -3 },
            ],
          },
        ],
        [{ id: 'cunete', presentationKg: 20 }]
      );

      expect(totals.marmitas[0].units).toBe(0);
      expect(totals.marmitas[0].cells).toEqual([
        { presentationId: 'cunete', units: 0, assignedKg: 0 },
      ]);
      expect(totals.totalUnits).toBe(0);
    });

    it('sincroniza 1 frasco de 300 g y 19 cuñetes de 20 kg en la matriz', () => {
      const totals = calculateSheetMatrixTotals(
        [
          {
            number: 1,
            totalKg: 466.57,
            presentationUnits: [
              {presentationId: 'frasco300', units: 1},
              {presentationId: 'cunete', units: 19},
            ],
          },
        ],
        [
          {id: 'frasco300', presentationKg: 0.3},
          {id: 'cunete', presentationKg: 20},
        ]
      );
      const marmita = totals.marmitas[0];

      expect(marmita.cells).toEqual([
        {presentationId: 'frasco300', units: 1, assignedKg: 0.3},
        {presentationId: 'cunete', units: 19, assignedKg: 380},
      ]);
      expect(marmita.units).toBe(20);
      expect(marmita.assignedKg).toBe(380.3);
      expect(marmita.estimatedKg).toBe(466.57);
      expect(marmita.missingKg).toBe(86.27);
      expect(totals.presentations.map((line) => line.units)).toEqual([1, 19]);
      expect(totals.totalUnits).toBe(20);
      expect(totals.assignedKg).toBe(380.3);
      expect(
        calculateSheetMerma({
          guavaKg: 381.18,
          sugarKg: 200,
          starchKg: 25,
          chemicalG: 250,
          acidG: 250,
          totalKg: 466.57,
        })
      ).toBe(140.11);
    });
  });

  describe('calculateSheetAggregates', () => {
    const presentations = [
      {id: 'cunete', presentationKg: 20},
      {id: 'p300', presentationKg: 0.3},
    ];

    it('cuadra kilos y unidades de seis marmitas con dos presentaciones', () => {
      const aggregates = calculateSheetAggregates(
        [
          {
            number: 1,
            guavaKg: 110,
            totalKg: 100,
            obtainedUnits: 14,
            presentationUnits: [
              {presentationId: 'cunete', units: 4},
              {presentationId: 'p300', units: 10},
            ],
          },
          {
            number: 2,
            guavaKg: 45,
            totalKg: 50,
            obtainedUnits: 7,
            presentationUnits: [
              {presentationId: 'cunete', units: 2},
              {presentationId: 'p300', units: 5},
            ],
          },
          {
            number: 3,
            guavaKg: 200,
            totalKg: 200,
            obtainedUnits: 10,
            presentationUnits: [
              {presentationId: 'cunete', units: 10},
              {presentationId: 'p300', units: 0},
            ],
          },
          {
            number: 4,
            guavaKg: 0,
            totalKg: 0,
            obtainedUnits: 0,
            presentationUnits: [
              {presentationId: 'cunete', units: 0},
              {presentationId: 'p300', units: 0},
            ],
          },
          {
            number: 5,
            guavaKg: 30,
            totalKg: 25.5,
            obtainedUnits: 6,
            presentationUnits: [
              {presentationId: 'cunete', units: 1},
              {presentationId: 'p300', units: 5},
            ],
          },
          {
            number: 6,
            guavaKg: 80,
            totalKg: 75,
            obtainedUnits: 13,
            presentationUnits: [
              {presentationId: 'cunete', units: 3},
              {presentationId: 'p300', units: 10},
            ],
          },
        ],
        presentations
      );

      expect(aggregates.totals.totalKg).toBe(450.5);
      expect(aggregates.totals.obtainedUnits).toBe(50);
      expect(aggregates.totals.mermaKg).toBe(19.5);
      expect(aggregates.mermaRows).toEqual([10, 0, 0, 0, 4.5, 5]);
      expect(aggregates.matrix.marmitas.map((row) => row.units)).toEqual([
        14, 7, 10, 0, 6, 13,
      ]);
      expect(aggregates.matrix.presentations.map((line) => line.units)).toEqual([
        20, 30,
      ]);
      expect(aggregates.presentationUnits).toEqual([
        {id: 'cunete', units: 20},
        {id: 'p300', units: 30},
      ]);
      expect(aggregates.matrix.totalUnits).toBe(50);
      expect(aggregates.matrix.assignedKg).toBe(409);

      expect(
        reconcileSheet({
          matrix: aggregates.matrix,
          obtainedUnits: aggregates.totals.obtainedUnits,
          estimatedKg: aggregates.totals.totalKg,
          presentationPackagingCosts: [
            {id: 'cunete', packagingCost: 20},
            {id: 'p300', packagingCost: 2},
          ],
          packagingCost: 22,
        }).ok
      ).toBe(true);
    });

    it('cuadra cuatro marmitas con una presentación', () => {
      const aggregates = calculateSheetAggregates(
        [1, 2, 3, 4].map((number) => ({
          number,
          totalKg: 10,
          obtainedUnits: 2,
          presentationUnits: [{presentationId: 'g5', units: 2}],
        })),
        [{id: 'g5', presentationKg: 5}]
      );

      expect(aggregates.totals.totalKg).toBe(40);
      expect(aggregates.totals.obtainedUnits).toBe(8);
      expect(aggregates.matrix.marmitas).toHaveLength(4);
      expect(aggregates.matrix.totalUnits).toBe(8);
      expect(aggregates.presentationUnits).toEqual([{id: 'g5', units: 8}]);
      expect(aggregates.matrix.assignedKg).toBe(40);
    });

    it('cuadra ocho marmitas con una presentación', () => {
      const aggregates = calculateSheetAggregates(
        [1, 2, 3, 4, 5, 6, 7, 8].map((number) => ({
          number,
          totalKg: 20,
          obtainedUnits: 4,
          presentationUnits: [{presentationId: 'g5', units: 4}],
        })),
        [{id: 'g5', presentationKg: 5}]
      );

      expect(aggregates.totals.totalKg).toBe(160);
      expect(aggregates.totals.obtainedUnits).toBe(32);
      expect(aggregates.matrix.marmitas).toHaveLength(8);
      expect(aggregates.matrix.totalUnits).toBe(32);
      expect(aggregates.presentationUnits).toEqual([{id: 'g5', units: 32}]);
      expect(aggregates.matrix.assignedKg).toBe(160);
    });

    it('suma las cestas capturadas junto al resto de totales', () => {
      const aggregates = calculateSheetAggregates(
        [
          {number: 1, basketsBase: 10.5, guavaKg: 301, totalKg: 280},
          {number: 2, basketsBase: 10.5, guavaKg: 302, totalKg: 285},
        ],
        [{id: 'cunete', presentationKg: 20}]
      );

      expect(aggregates.totals.basketsBase).toBe(21);
      expect(aggregates.totals.guavaKg).toBe(603);
      expect(aggregates.totals.totalKg).toBe(565);
    });

    it('normaliza capturas con más decimales antes de sumar', () => {
      const aggregates = calculateSheetAggregates(
        [
          {
            number: 1,
            totalKg: 100.006,
            obtainedUnits: 5.006,
            presentationUnits: [{presentationId: 'g5', units: 5.006}],
          },
          {
            number: 2,
            totalKg: 20.004,
            obtainedUnits: 4.007,
            presentationUnits: [{presentationId: 'g5', units: 4.007}],
          },
        ],
        [{id: 'g5', presentationKg: 5}]
      );

      expect(aggregates.totals.totalKg).toBe(120.01);
      expect(aggregates.totals.obtainedUnits).toBe(9.02);
      expect(aggregates.matrix.totalUnits).toBe(9.02);
      expect(aggregates.presentationUnits).toEqual([{id: 'g5', units: 9.02}]);
      expect(aggregates.matrix.marmitas[0].cells[0].units).toBe(5.01);
    });

    it('respeta la Cant. obtenida heredada con una sola presentación', () => {
      const aggregates = calculateSheetAggregates(
        [{number: 1, totalKg: 466.57, obtainedUnits: 20}],
        [{id: 'cunete', presentationKg: 20}]
      );

      expect(aggregates.totals.obtainedUnits).toBe(20);
      expect(aggregates.matrix.totalUnits).toBe(20);
      expect(aggregates.presentationUnits).toEqual([{id: 'cunete', units: 20}]);
      expect(aggregates.matrix.marmitas[0].cells).toEqual([
        {presentationId: 'cunete', units: 20, assignedKg: 400},
      ]);
    });
  });

  describe('reconcileSheet', () => {
    const presentations = [
      {id: 'cunete', presentationKg: 20},
      {id: 'caja', presentationKg: 20},
    ];
    const marmitas = [
      {
        number: 1,
        totalKg: 100,
        presentationUnits: [
          {presentationId: 'cunete', units: 3},
          {presentationId: 'caja', units: 2},
        ],
      },
      {
        number: 2,
        totalKg: 60,
        presentationUnits: [
          {presentationId: 'cunete', units: 1},
          {presentationId: 'caja', units: 2},
        ],
      },
    ];

    function reconcile(overrides: {
      obtainedUnits?: number;
      estimatedKg?: number;
      packagingCost?: number;
    } = {}) {
      return reconcileSheet({
        matrix: calculateSheetMatrixTotals(marmitas, presentations),
        obtainedUnits: overrides.obtainedUnits ?? 8,
        estimatedKg: overrides.estimatedKg ?? 160,
        presentationPackagingCosts: [
          {id: 'cunete', packagingCost: 12},
          {id: 'caja', packagingCost: 8},
        ],
        packagingCost: overrides.packagingCost ?? 20,
      });
    }

    it('confirma que filas, columnas, kilos, obtenidas y empaques cuadran', () => {
      const result = reconcile();
      expect(result.ok).toBe(true);
      expect(result.checks.length).toBe(7);
      expect(result.checks.every((check) => check.ok)).toBe(true);
      expect(result.totalUnits).toBe(8);
      expect(result.totalAssignedKg).toBe(160);
      expect(result.totalEstimatedKg).toBe(160);
      expect(result.packagingCost).toBe(20);
    });

    it('detecta una Cant. obtenida diferente a la matriz', () => {
      const result = reconcile({obtainedUnits: 7});
      const failed = result.checks.filter((check) => !check.ok).map((check) => check.key);
      expect(failed).toContain('obtainedUnits');
      expect(result.ok).toBe(false);
    });

    it('detecta empaques que no coinciden con el resumen', () => {
      const result = reconcile({packagingCost: 22});
      const failed = result.checks.filter((check) => !check.ok).map((check) => check.key);
      expect(failed).toEqual(['packagingCost']);
    });

    it('tolera diferencias de redondeo de un centavo', () => {
      expect(reconcile({obtainedUnits: 8.01}).ok).toBe(true);
      expect(reconcile({packagingCost: 20.01}).ok).toBe(true);
    });
  });

  describe('captura manual de unidades frente a kilos totales (M1/M2)', () => {
    const galon5 = {id: 'galon5', presentationKg: 5};
    const m1Ingredients = {
      guavaKg: 301.6,
      sugarKg: 200,
      starchKg: 25,
      chemicalG: 250,
      acidG: 300,
    };
    const m2Ingredients = {
      guavaKg: 300.6,
      sugarKg: 200,
      starchKg: 20,
      chemicalG: 251,
      acidG: 300,
    };

    it('documenta la estimación actual de kilos y unidades desde insumos', () => {
      const m1 = describeTotalKgCalculation(m1Ingredients, 88.6, 467.05, false);
      const m2 = describeTotalKgCalculation(m2Ingredients, 88.6, 461.74, false);

      // El agua/gasoil capturado (30) no entra en la masa del producto.
      expect(m1.ingredientKg).toBe(527.15);
      expect(m1.estimatedKg).toBe(467.05);
      expect(calculateObtainedUnits(m1.capturedKg, 5)).toBe(93.41);
      expect(m2.ingredientKg).toBe(521.15);
      expect(m2.estimatedKg).toBe(461.74);
      expect(calculateObtainedUnits(m2.capturedKg, 5)).toBe(92.35);
    });

    it('conserva 77.5 y 18.2 capturados aunque no cuadren con 385 y 360 kg', () => {
      const totals = calculateSheetMatrixTotals(
        [
          {
            number: 1,
            totalKg: 385,
            obtainedUnits: 77.5,
            presentationUnits: [{presentationId: 'galon5', units: 77.5}],
          },
          {
            number: 2,
            totalKg: 360,
            obtainedUnits: 18.2,
            presentationUnits: [{presentationId: 'galon5', units: 18.2}],
          },
        ],
        [galon5]
      );

      expect(totals.marmitas[0].units).toBe(77.5);
      expect(totals.marmitas[0].assignedKg).toBe(387.5);
      expect(totals.marmitas[0].excessKg).toBe(2.5);
      expect(totals.marmitas[1].units).toBe(18.2);
      expect(totals.marmitas[1].assignedKg).toBe(91);
      expect(totals.marmitas[1].missingKg).toBe(269);
      expect(totals.presentations[0].unitsByMarmita).toEqual([
        {number: 1, units: 77.5},
        {number: 2, units: 18.2},
      ]);
    });

    it('mantiene la unidad capturada aunque los kilos se capturen después', () => {
      expect(
        resolveMarmitaUnits({
          totalKg: 385,
          presentations: [galon5],
          presentationUnits: [{presentationId: 'galon5', units: 77.5}],
          preferManualUnits: true,
        })
      ).toBe(77.5);
      expect(
        resolveMarmitaUnits({
          totalKg: 360,
          presentations: [galon5],
          presentationUnits: [{presentationId: 'galon5', units: 18.2}],
          preferManualUnits: true,
        })
      ).toBe(18.2);
    });
  });

  describe('sugerencias al heredar estructura', () => {
    it('trata el cero en todas las celdas como ausencia de captura', () => {
      const cells = [{presentationId: 'galon5', units: 0}];
      expect(hasCapturedPresentationUnits(0, cells)).toBe(false);
      expect(hasCapturedPresentationUnits(77.5, cells)).toBe(true);
      expect(
        hasCapturedPresentationUnits(0, [{presentationId: 'galon5', units: 18.2}])
      ).toBe(true);
    });

    it('convierte los kilos restantes en la presentación activa', () => {
      expect(kgRemainingForPresentation(360, 91)).toBe(269);
      expect(calculateRemainingKgUnits(360, 91, 20)).toBe(13.45);
      expect(calculateRemainingKgUnits(360, 91, 5)).toBe(53.8);
    });

    it('no escribe sugerencias cuando los kilos asignados ya exceden la captura', () => {
      expect(kgRemainingForPresentation(385, 387.5)).toBe(0);
      expect(calculateRemainingKgUnits(385, 387.5, 5)).toBe(0);
    });
  });
});
