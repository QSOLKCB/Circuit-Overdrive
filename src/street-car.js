// SPDX-License-Identifier: Apache-2.0
import {createVehicle} from '../vendor/vanillajs/modules/vehicle3d/index.js';
import {compileVehicleBuild} from './vehicle-builds.js';

// The touring contact solver uses equal masses and one common box. Fit each
// workshop car to that class, retaining its power/weight, static suspension sag,
// damping and tyre stiffness per kg. Gearing, driven axles, rolling resistance,
// steering, wheel radius, grip and the owner's installed adjustments still apply.
export function streetCar(entry, touring) {
  const {recipe:r,build} = compileVehicleBuild(entry.modelId,entry.build);
  const k = touring.mass / r.mass;
  const scaleX = touring.chassis.width / r.chassis.width;
  const scaleZ = touring.chassis.length / r.chassis.length;
  const vehicle = createVehicle({
    ...r, mass:touring.mass, chassis:touring.chassis, inertia:touring.inertia, drag:r.drag*k,
    wheel:{...r.wheel, track:touring.chassis.width, wheelbase:r.wheel.wheelbase*scaleZ},
    engine:{...r.engine, engineBrake:r.engine.engineBrake*k,
      torqueCurve:r.engine.torqueCurve.map(([rpm,torque])=>[rpm,torque*k])},
    suspension:{...r.suspension, spring:r.suspension.spring*k, damper:r.suspension.damper*k},
    tyres:{...r.tyres, corneringStiffness:r.tyres.corneringStiffness*k}
  });
  const compression = r.mass * 9.81 / (4*r.suspension.spring);
  const rideHeight = r.wheel.radius + r.suspension.restLength - compression;
  return Object.freeze({vehicle,build,compression,rideHeight,scaleX,scaleZ});
}
