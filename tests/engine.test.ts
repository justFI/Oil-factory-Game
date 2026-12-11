import { describe, expect, it } from 'vitest';
import {
  acceptContract,
  computeCduYields,
  connectPipe,
  performSeismicSurvey,
  placeBuilding,
  purgeBuilding,
  removePipe,
  repayLoan,
  setBuildingControl,
  stepSimulation,
  takeLoan,
  unlockTech,
  upgradeBuilding,
} from '../src/sim/engine';
import { createCareerState, createSandboxState } from '../src/sim/presets';

describe('simulation engine v2 — Steam-tier systems', () => {
  it('completes extraction -> distillation -> multi-fuel loader -> REAL car retail sales & advances stage with rewards', () => {
    const state = createCareerState(202601);
    const startEp = state.ep;

    // 1. Survey discovers another reservoir (or returns sonar echo on miss)
    const missSurvey = performSeismicSurvey(state, 1, 1);
    expect(missSurvey.cost).toBe(350);
    // Discover second reservoir directly at its generated position
    const hiddenConv = state.reservoirs.find((r) => r.kind === 'conventional' && !r.discovered)!;
    const hitSurvey = performSeismicSurvey(state, hiddenConv.gx, hiddenConv.gz);
    expect(hitSurvey.discoveredIds).toContain(hiddenConv.id);

    // 2. Build Stage 1 loop using a SINGLE multi-fuel loading bay for BOTH gasoline & diesel!
    const starter = state.reservoirs.find((r) => r.discovered)!;
    const pj = placeBuilding(state, 'pumpjack', starter.gx - 1, starter.gz - 1, 0).building!;
    const cdu = placeBuilding(state, 'distillation_tower', 16, 10, 0).building!;
    const flare = placeBuilding(state, 'flare_stack', 16, 6, 0).building!;
    const bay = placeBuilding(state, 'loading_bay', 21, 9, 0).building!;

    expect(connectPipe(state, pj.id, 'crude_out', cdu.id, 'crude_in').ok).toBe(true);
    expect(connectPipe(state, cdu.id, 'lpg_out', flare.id, 'waste_in_a').ok).toBe(true);
    expect(connectPipe(state, cdu.id, 'gasoline_out', bay.id, 'fuel_in_a').ok).toBe(true);
    // Multi-fuel bay accepts diesel on port B simultaneously without locking!
    expect(connectPipe(state, cdu.id, 'diesel_out', bay.id, 'fuel_in_b').ok).toBe(true);
    expect(connectPipe(state, cdu.id, 'heavy_out', flare.id, 'waste_in_b').ok).toBe(true);

    // Run 650 steps (65s) so trucks deliver and real customer cars fuel up & pay
    for (let i = 0; i < 650; i++) {
      stepSimulation(state, 0.1);
    }

    expect(state.stats.totalCrudeExtracted).toBeGreaterThan(200);
    expect(state.stats.totalFuelSold).toBeGreaterThan(75);
    expect(state.stats.totalRevenue).toBeGreaterThan(3000);
    // Flaring heavy + LPG incurred real carbon tax
    expect(state.stats.totalCarbonTax).toBeGreaterThan(100);
    // Stage 1 completed and rewarded EP!
    expect(state.stage).toBeGreaterThanOrEqual(2);
    expect(state.ep).toBeGreaterThan(startEp);
  });

  it('triggers heavy oil backup alert when disconnected and resolves cleanly with FCC', () => {
    const state = createCareerState(202601);
    state.stage = 2;
    state.stageUnlockedMax = 2;
    state.cash = 50000;

    const starter = state.reservoirs.find((r) => r.discovered)!;
    const pj = placeBuilding(state, 'pumpjack', starter.gx - 1, starter.gz - 1, 0).building!;
    const cdu = placeBuilding(state, 'distillation_tower', 16, 10, 0).building!;
    const flare = placeBuilding(state, 'flare_stack', 16, 6, 0).building!;
    const bay = placeBuilding(state, 'loading_bay', 21, 10, 0).building!;

    connectPipe(state, pj.id, 'crude_out', cdu.id, 'crude_in');
    connectPipe(state, cdu.id, 'lpg_out', flare.id, 'waste_in_a');
    connectPipe(state, cdu.id, 'gasoline_out', bay.id, 'fuel_in_a');
    connectPipe(state, cdu.id, 'diesel_out', bay.id, 'fuel_in_b');

    cdu.buffers.heavy_oil = 179;
    cdu.buffers.crude = 50;
    stepSimulation(state, 0.1);
    expect(cdu.alertKey).toBe('heavy_oil_backed_up');

    const fcc = placeBuilding(state, 'cat_cracker', 17, 15, 0).building!;
    expect(connectPipe(state, cdu.id, 'heavy_out', fcc.id, 'heavy_in').ok).toBe(true);
    for (let i = 0; i < 50; i++) {
      stepSimulation(state, 0.1);
    }
    expect(cdu.buffers.heavy_oil!).toBeLessThan(150);
    expect(fcc.totalProcessed).toBeGreaterThan(5);
  });

  it('fairly splits storage tank outflow 50/50, respects hold valve, and unlocks assignedFluid on remove/purge', () => {
    const state = createSandboxState(202601);
    const tankSrc = placeBuilding(state, 'storage_tank', 14, 10, 0).building!;
    const tankA = placeBuilding(state, 'storage_tank', 18, 8, 0).building!;
    const tankB = placeBuilding(state, 'storage_tank', 18, 12, 0).building!;
    tankSrc.assignedFluid = 'gasoline';
    tankSrc.buffers.gasoline = 100;

    const pA = connectPipe(state, tankSrc.id, 'out_a', tankA.id, 'in_main');
    const pB = connectPipe(state, tankSrc.id, 'out_b', tankB.id, 'in_main');
    expect(pA.ok && pB.ok).toBe(true);

    // 1. Valve HOLD blocks all outflow
    setBuildingControl(state, tankSrc.id, { valveMode: 'hold' });
    stepSimulation(state, 0.5);
    expect(tankA.buffers.gasoline ?? 0).toBe(0);
    expect(tankB.buffers.gasoline ?? 0).toBe(0);

    // 2. Valve OPEN with EVEN split distributes 50/50 without starving branch B!
    setBuildingControl(state, tankSrc.id, { valveMode: 'open', splitMode: 'even' });
    for (let i = 0; i < 15; i++) stepSimulation(state, 0.1);
    const amtA = tankA.buffers.gasoline ?? 0;
    const amtB = tankB.buffers.gasoline ?? 0;
    expect(amtA).toBeGreaterThan(5);
    expect(amtB).toBeGreaterThan(5);
    expect(Math.abs(amtA - amtB)).toBeLessThan(1.5);

    // 3. Removing pipes + Purge cleanly unlocks assignedFluid so tank can switch fluids
    removePipe(state, pA.pipe!.id);
    removePipe(state, pB.pipe!.id);
    purgeBuilding(state, tankSrc.id);
    expect(tankSrc.assignedFluid).toBeUndefined();
  });

  it('adapts CDU yields by crude blend (light vs heavy) and active furnace temperature mode', () => {
    const state = createSandboxState(202601);
    const cdu = placeBuilding(state, 'distillation_tower', 16, 10, 0).building!;

    cdu.crudeBlend = { light: 1, medium: 0, heavy: 0 };
    const lightYield = computeCduYields(cdu);

    cdu.crudeBlend = { light: 0, medium: 0, heavy: 1 };
    const heavyYield = computeCduYields(cdu);
    expect(lightYield.gasoline).toBeGreaterThan(heavyYield.gasoline + 0.2);
    expect(heavyYield.heavy_oil).toBeGreaterThan(lightYield.heavy_oil + 0.25);

    // Furnace mode shifts diesel vs gasoline
    cdu.crudeBlend = { light: 0, medium: 1, heavy: 0 };
    setBuildingControl(state, cdu.id, { cduMode: 'heavy' });
    const heavyMode = computeCduYields(cdu);
    setBuildingControl(state, cdu.id, { cduMode: 'light' });
    const lightMode = computeCduYields(cdu);
    expect(heavyMode.diesel).toBeGreaterThan(lightMode.diesel + 0.1);
    expect(lightMode.gasoline).toBeGreaterThan(heavyMode.gasoline + 0.1);
  });

  it('supports HDS sulfur recovery spec, bulk Marine Export Terminal, contracts, tech research & loans', () => {
    const state = createSandboxState(202601);
    state.cash = 40000;
    state.ep = 0;

    // Loan borrow & repay
    expect(takeLoan(state, 10000)).toBe(true);
    expect(state.loanBalance).toBe(10000);
    expect(repayLoan(state, 10000)).toBe(true);
    expect(state.loanBalance).toBe(0);

    // HDS Sulfur Recovery Lv.2 Spec earns real industrial sulfur byproduct cash
    const hds = placeBuilding(state, 'desulfurizer', 20, 6, 0).building!;
    expect(upgradeBuilding(state, hds.id, 'hds_sulfur_recovery')).toBe(true);
    hds.buffers.gasoline = 180;

    // Marine Export Terminal offshore ships bulk premium gasoline & fulfills contract!
    const port = placeBuilding(state, 'export_terminal', 31, 1, 0).building!;
    expect(connectPipe(state, hds.id, 'premium_out', port.id, 'export_in_a').ok).toBe(true);

    // Inject a premium gasoline contract and accept it
    state.contractOffers = [
      {
        id: 'ctr_test',
        titleZh: '测试出口单',
        titleEn: 'Test Export Deal',
        clientZh: '测试港口',
        clientEn: 'Test Port',
        fluid: 'premium_gasoline',
        targetBbl: 80,
        durationSec: 180,
        rewardCash: 5000,
        rewardEp: 30,
        rewardRep: 10,
        penaltyCash: 1000,
        tier: 2,
        expiresInSec: 120,
      },
    ];
    expect(acceptContract(state, 'ctr_test')).toBe(true);

    for (let i = 0; i < 320; i++) {
      stepSimulation(state, 0.1);
    }

    expect(state.stats.totalByproductRevenue).toBeGreaterThan(500);
    expect(state.stats.totalExported).toBeGreaterThanOrEqual(80);
    expect(state.completedContractsCount).toBe(1);
    expect(state.ep).toBeGreaterThanOrEqual(30);

    // Spend earned EP on Engineering Tech
    expect(unlockTech(state, 'seismic_3d')).toBe(true);
    expect(state.unlockedTechs).toContain('seismic_3d');
  });

  it('does NOT complete Stage 1 or campaign when only connecting Pumpjack -> Distiller without Loading Bay and sales', () => {
    const state = createCareerState(202601);
    const starter = state.reservoirs.find((r) => r.discovered)!;
    const pj = placeBuilding(state, 'pumpjack', starter.gx - 1, starter.gz - 1, 0).building!;
    const cdu = placeBuilding(state, 'distillation_tower', 16, 10, 0).building!;
    expect(connectPipe(state, pj.id, 'crude_out', cdu.id, 'crude_in').ok).toBe(true);

    for (let i = 0; i < 100; i++) {
      stepSimulation(state, 0.1);
    }

    const mDistill = state.milestones.find((m) => m.id === 'm1_distill')!;
    const mLoader = state.milestones.find((m) => m.id === 'm1_loader')!;
    const mSell = state.milestones.find((m) => m.id === 'm1_sell')!;

    expect(mDistill.completed).toBe(true);
    expect(mLoader.completed).toBe(false);
    expect(mSell.completed).toBe(false);
    expect(state.stage).toBe(1);
    expect(state.campaignResult).toBeNull();
    expect(state.milestones.every((m) => m.completed)).toBe(false);
  });
});
