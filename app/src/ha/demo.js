// Offline demo: simulated entities + a sample device layout. Only used when no Home Assistant is
// connected; the sample layout is never saved over your real one.
import { H } from '../plan/house.js';
import { ceilAt } from '../plan/geom.js';

const c = (room, x, y, drop = 0) => [x, y, Math.round(ceilAt(room, x, y) - drop)];

export const SAMPLE_DEVICES = [
  { type: 'fan',   name: 'Living room fan',      entity: 'fan.living_room',           room: 'living',    pos: c('living', 93, 591, 14) },
  { type: 'light', name: 'Floor lamp',           entity: 'light.living_room_lamp',    room: 'living',    pos: [24, 520, 58], kind: 'lamp' },
  { type: 'light', name: 'Island pendants',      entity: 'light.kitchen_pendants',    room: 'kitchen',   pos: c('kitchen', 90, 328, 30), kind: 'pendant' },
  { type: 'light', name: 'Kitchen lights',       entity: 'light.kitchen',             room: 'kitchen',   pos: c('kitchen', 110, 272, 1) },
  { type: 'light', name: 'Breakfast chandelier', entity: 'light.breakfast_chandelier', room: 'breakfast', pos: c('breakfast', 95, 442, 30), kind: 'chandelier' },
  { type: 'light', name: 'Dining chandelier',    entity: 'light.dining_chandelier',   room: 'dining',    pos: [69, 142, H - 30], kind: 'chandelier' },
  { type: 'light', name: 'Foyer pendant',        entity: 'light.foyer',               room: 'foyer',     pos: [185, 168, H - 22], kind: 'pendant' },
  { type: 'light', name: 'Bedroom hall',         entity: 'light.hall',                room: 'hall_n',    pos: [240, 510, H - 1] },
  { type: 'light', name: 'Primary bedroom',      entity: 'light.primary_bedroom',     room: 'primary',   pos: [300, 705, H - 1] },
  { type: 'fan',   name: 'Primary fan',          entity: 'fan.primary_bedroom',       room: 'primary',   pos: [255, 705, H - 12] },
  { type: 'light', name: 'Primary bath',         entity: 'light.primary_bath',        room: 'primbath',  pos: [404, 748, H - 1] },
  { type: 'light', name: 'Walk-in closet',       entity: 'light.walk_in_closet',      room: 'walkin',    pos: [404, 650, H - 1] },
  { type: 'light', name: 'Bedroom 2',            entity: 'light.bedroom_2',           room: 'bed2',      pos: [383, 550, H - 1] },
  { type: 'light', name: 'Bedroom 3',            entity: 'light.bedroom_3',           room: 'bed3',      pos: [384, 427, H - 1] },
  { type: 'light', name: 'Hall bath',            entity: 'light.hall_bath',           room: 'hallbath',  pos: [226, 430, H - 1] },
  { type: 'light', name: 'Retreat',              entity: 'light.retreat',             room: 'retreat',   pos: [366, 302, H - 1] },
  { type: 'light', name: 'Laundry',              entity: 'light.laundry',             room: 'laundry',   pos: [232, 281, H - 1] },
  { type: 'light', name: 'Garage',               entity: 'light.garage',              room: 'garage',    pos: [300, 120, H - 1], kind: 'strip' },
  { type: 'light', name: 'Front porch',          entity: 'light.front_porch',         room: 'frontporch', pos: [150, 91, 70], kind: 'sconce', face: -90, outdoor: true },
  { type: 'light', name: 'Garage coach lights',  entity: 'light.garage_coach',        room: 'driveway',  pos: [461, 12, 88], kind: 'sconce', face: 0, outdoor: true },
  { type: 'light', name: 'Back porch',           entity: 'light.back_porch',          room: 'backporch', pos: [93, 750, H - 1], outdoor: true },
  { type: 'lock',  name: 'Front door',           entity: 'lock.front_door',           room: 'foyer',     pos: [200, 98, 38], face: 90 },
  { type: 'lock',  name: 'Back door',            entity: 'lock.back_door',            room: 'living',    pos: [173, 691.5, 38], face: -90 },
  { type: 'lock',  name: 'Garage entry',         entity: 'lock.garage_entry',         room: 'laundry',   pos: [240, 243.5, 38], face: 90 },
  { type: 'cover', name: 'Garage door',          entity: 'cover.garage_door',         room: 'garage',    pos: [380, 120, H - 10], sub: 'garage', target: 'garage_door' },
  { type: 'cover', name: 'Living room blinds',   entity: 'cover.living_room_blinds',  room: 'living',    pos: [3.5, 605, 82], sub: 'blind', windows: ['living_w', 'living_back'] },
  { type: 'cover', name: 'Dining blinds',        entity: 'cover.dining_blinds',       room: 'dining',    pos: [65, 71, 82], sub: 'blind', windows: ['dining_l', 'dining_r'] },
  { type: 'cover', name: 'Primary blinds',       entity: 'cover.primary_blinds',      room: 'primary',   pos: [270, 804, 82], sub: 'blind', windows: ['primary_l', 'primary_m', 'primary_r'] },
  { type: 'climate', name: 'Thermostat',         entity: 'climate.house',             room: 'living',    pos: [184.2, 600, 60], face: 180 },
  { type: 'media', name: 'Living room TV',       entity: 'media_player.living_room_tv', room: 'living',  pos: [19, 672, 60], sub: 'tv', face: -45, w: 1.2 },
  { type: 'media', name: 'Kitchen speaker',      entity: 'media_player.kitchen_speaker', room: 'kitchen', pos: [40, 226, 36] },
  { type: 'switch', name: 'Coffee maker',        entity: 'switch.coffee_maker',       room: 'kitchen',   pos: [118, 226, 36], sub: 'coffee', face: 90 },
  { type: 'switch', name: 'Fireplace',           entity: 'switch.fireplace',          room: 'living',    pos: [17, 675, 8], sub: 'fireplace', face: -45 },
  { type: 'switch', name: 'Sprinklers',          entity: 'switch.sprinklers',         room: 'frontporch', pos: [90, -150, 0], sub: 'sprinkler', outdoor: true },
  { type: 'contact', name: 'Front door sensor',  entity: 'binary_sensor.front_door',  room: 'foyer',     pos: [168, 98, 82], door: 'front' },
  { type: 'contact', name: 'Back door sensor',   entity: 'binary_sensor.back_door',   room: 'living',    pos: [149, 691.5, 82], door: 'back' },
  { type: 'motion', name: 'Hall motion',         entity: 'binary_sensor.hall_motion', room: 'hall_n',    pos: [210, 520, H - 2] },
  { type: 'smoke', name: 'Hall smoke alarm',     entity: 'binary_sensor.hall_smoke',  room: 'hall_n',    pos: [270, 510, H - 1] },
  { type: 'leak',  name: 'Kitchen leak sensor',  entity: 'binary_sensor.kitchen_leak', room: 'kitchen',  pos: [70, 342, 0] },
  { type: 'leak',  name: 'Water heater leak',    entity: 'binary_sensor.water_heater_leak', room: 'garage', pos: [250, 40, 0] },
  { type: 'temp',  name: 'Living temperature',   entity: 'sensor.living_temperature', room: 'living',    pos: [184.2, 640, 60], humidity: 'sensor.living_humidity' },
  { type: 'camera', name: 'Front door camera',   entity: 'camera.front_door',         room: 'frontporch', pos: [222, 91, 84], face: -90, outdoor: true },
  { type: 'camera', name: 'Driveway camera',     entity: 'camera.driveway',           room: 'driveway',  pos: [461, 236, 90], face: -30, outdoor: true },
  { type: 'vacuum', name: 'Robot vacuum',        entity: 'vacuum.robot',              room: 'living',    pos: [176, 540, 0] },
  { type: 'alarm', name: 'Alarm keypad',         entity: 'alarm_control_panel.home',  room: 'laundry',   pos: [192.5, 262, 52], face: 0 },
];

const now = () => new Date().toISOString();
export class Demo {
  constructor(ha) { this.ha = ha; }
  set(id, state, attrs = {}, merge = true) {
    const old = this.ha.states[id]; const attributes = merge && old ? { ...old.attributes, ...attrs } : attrs;
    this.ha.states[id] = { entity_id: id, state: String(state), attributes, last_updated: now(), last_changed: now() };
    this.ha.emit([id]);
  }
  init() {
    const L = (id, on, br = 200, k = 2900) => this.set(id, on ? 'on' : 'off', { friendly_name: SAMPLE_DEVICES.find(d => d.entity === id)?.name, brightness: on ? br : null, color_temp_kelvin: k, supported_color_modes: ['color_temp'], color_mode: 'color_temp' }, false);
    SAMPLE_DEVICES.filter(d => d.type === 'light').forEach((d, i) => L(d.entity, [0, 2, 4, 6, 18].includes(i), 180 + (i % 3) * 25));
    this.set('fan.living_room', 'on', { percentage: 33, friendly_name: 'Living room fan' }); this.set('fan.primary_bedroom', 'off', { percentage: 0 });
    ['front_door', 'back_door', 'garage_entry'].forEach((k, i) => this.set('lock.' + k, i === 2 ? 'unlocked' : 'locked', { friendly_name: k.replace('_', ' ') }));
    this.set('cover.garage_door', 'closed', { current_position: 0, device_class: 'garage' });
    ['living_room_blinds', 'dining_blinds', 'primary_blinds'].forEach((k, i) => this.set('cover.' + k, 'open', { current_position: [100, 60, 30][i] }));
    this.set('climate.house', 'heat_cool', { current_temperature: 71, temperature: 72, target_temp_low: 68, target_temp_high: 75, hvac_action: 'idle', hvac_modes: ['off', 'heat', 'cool', 'heat_cool'] });
    this.set('media_player.living_room_tv', 'playing', { media_title: 'Evening news', volume_level: .3 }); this.set('media_player.kitchen_speaker', 'idle', { volume_level: .4 });
    this.set('switch.coffee_maker', 'off'); this.set('switch.fireplace', 'on'); this.set('switch.sprinklers', 'off');
    ['front_door', 'back_door', 'hall_motion', 'hall_smoke', 'kitchen_leak', 'water_heater_leak'].forEach(k => this.set('binary_sensor.' + k, 'off'));
    this.set('sensor.living_temperature', '71.4', { unit_of_measurement: '°F' }); this.set('sensor.living_humidity', '44', { unit_of_measurement: '%' });
    this.set('camera.front_door', 'streaming'); this.set('camera.driveway', 'idle');
    this.set('vacuum.robot', 'docked'); this.set('alarm_control_panel.home', 'disarmed');
    this.set('weather.home', 'partlycloudy', { temperature: 64, friendly_name: 'Home' });
    this.set('person.ken', 'home', { friendly_name: 'Ken' }); this.set('person.guest', 'not_home', { friendly_name: 'Guest' });
    [['movie_night', 'Movie night'], ['good_morning', 'Good morning'], ['good_night', 'Good night'], ['away', 'Away']].forEach(([k, n]) => this.set('scene.' + k, 'scening', { friendly_name: n }));
    // a little life: motion in the hall every so often
    setInterval(() => { this.set('binary_sensor.hall_motion', 'on'); setTimeout(() => this.set('binary_sensor.hall_motion', 'off'), 4000); }, 30000);
  }
  animate(from, to, ms, apply, done) { const t0 = performance.now(); const step = () => { const k = Math.min(1, (performance.now() - t0) / ms); apply(Math.round(from + (to - from) * k)); if (k < 1) requestAnimationFrame(step); else done && done(); }; step(); }
  call(domain, service, data) {
    const ids = [].concat(data.entity_id || []);
    for (const id of ids) {
      const s = this.ha.states[id]; if (!s) continue; const a = s.attributes;
      if (domain === 'light') {
        if (service === 'turn_off' || (service === 'toggle' && s.state === 'on')) this.set(id, 'off');
        else { const at = {}; if (data.brightness_pct != null) at.brightness = Math.round(data.brightness_pct * 2.55); else if (!a.brightness) at.brightness = 200; if (data.color_temp_kelvin) at.color_temp_kelvin = data.color_temp_kelvin; this.set(id, 'on', at); }
      } else if (domain === 'fan') {
        if (service === 'turn_off' || (service === 'toggle' && s.state === 'on')) this.set(id, 'off', { percentage: 0 });
        else if (service === 'set_percentage') this.set(id, data.percentage > 0 ? 'on' : 'off', { percentage: data.percentage });
        else this.set(id, 'on', { percentage: a.percentage || 50 });
      } else if (domain === 'cover') {
        const cur = a.current_position ?? 0; if (service === 'stop_cover') { this.set(id, cur ? 'open' : 'closed'); continue; }
        const to = service === 'open_cover' ? 100 : service === 'close_cover' ? 0 : service === 'toggle' ? (cur ? 0 : 100) : data.position;
        if (to === cur) continue;
        this.animate(cur, to, id.includes('garage') ? 9000 : 2500, v => this.set(id, to > cur ? 'opening' : 'closing', { current_position: v }), () => this.set(id, to === 0 ? 'closed' : 'open', { current_position: to }));
      } else if (domain === 'lock') { const lk = service === 'lock'; this.set(id, lk ? 'locking' : 'unlocking'); setTimeout(() => this.set(id, lk ? 'locked' : 'unlocked'), 900); }
      else if (domain === 'climate') { if (service === 'set_temperature') this.set(id, s.state, { temperature: data.temperature }); if (service === 'set_hvac_mode') this.set(id, data.hvac_mode); }
      else if (domain === 'media_player') { if (service === 'volume_set') this.set(id, s.state, { volume_level: data.volume_level }); else { const m = { turn_on: 'idle', turn_off: 'off', media_play: 'playing', media_pause: 'paused', media_play_pause: s.state === 'playing' ? 'paused' : 'playing', toggle: s.state === 'off' ? 'idle' : 'off' }[service]; if (m) this.set(id, m); } }
      else if (domain === 'switch' || domain === 'homeassistant') this.set(id, service === 'toggle' ? (s.state === 'on' ? 'off' : 'on') : service === 'turn_on' ? 'on' : 'off');
      else if (domain === 'vacuum') { this.set(id, { start: 'cleaning', pause: 'paused', return_to_base: 'returning', stop: 'idle' }[service] || s.state); if (service === 'return_to_base') setTimeout(() => this.set(id, 'docked'), 7000); }
      else if (domain === 'alarm_control_panel') this.set(id, { alarm_arm_home: 'armed_home', alarm_arm_away: 'armed_away', alarm_disarm: 'disarmed' }[service] || s.state);
      else if (domain === 'scene') this.scene(id.split('.')[1]);
    }
  }
  scene(name) {
    const lights = SAMPLE_DEVICES.filter(d => d.type === 'light').map(d => d.entity);
    const only = (on, br = 200, k = 2700) => lights.forEach(e => this.call('light', on.includes(e) ? 'turn_on' : 'turn_off', { entity_id: e, brightness_pct: br / 2.55, color_temp_kelvin: k }));
    if (name === 'movie_night') { only(['light.living_room_lamp'], 60, 2200); this.set('media_player.living_room_tv', 'playing', { media_title: 'Movie night' }); this.call('cover', 'close_cover', { entity_id: 'cover.living_room_blinds' }); }
    if (name === 'good_morning') { only(['light.kitchen', 'light.kitchen_pendants', 'light.breakfast_chandelier'], 230, 4000); this.call('cover', 'open_cover', { entity_id: ['cover.living_room_blinds', 'cover.dining_blinds', 'cover.primary_blinds'] }); this.set('switch.coffee_maker', 'on'); }
    if (name === 'good_night') { only(['light.front_porch'], 80, 2400); ['front_door', 'back_door', 'garage_entry'].forEach(k => this.set('lock.' + k, 'locked')); this.set('alarm_control_panel.home', 'armed_home'); this.call('cover', 'close_cover', { entity_id: ['cover.garage_door', 'cover.living_room_blinds', 'cover.dining_blinds', 'cover.primary_blinds'] }); this.set('media_player.living_room_tv', 'off'); this.set('switch.fireplace', 'off'); }
    if (name === 'away') { only([]); ['front_door', 'back_door', 'garage_entry'].forEach(k => this.set('lock.' + k, 'locked')); this.set('alarm_control_panel.home', 'armed_away'); this.call('cover', 'close_cover', { entity_id: 'cover.garage_door' }); }
  }
}
