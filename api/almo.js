const { TuyaContext } = require('@tuya/tuya-connector-nodejs');

const tuya = new TuyaContext({
  baseUrl: process.env.TUYA_BASE_URL || 'https://openapi-sg.iotbing.com',
  accessKey: process.env.TUYA_ACCESS_ID,
  secretKey: process.env.TUYA_ACCESS_SECRET,
});

const DEVICE_ID = process.env.ALMO_DEVICE_ID;
const STANDARD_DPS = ['switch_1', 'countdown_1', 'weather_delay', 'normal_timer'];

module.exports = async (req, res) => {
  try {
    // --- MODE KONTROL (POST) ---
    if (req.method === 'POST') {
      const { code, value } = req.body;

      // Jika perintah berupa Timer (ON dengan durasi detik)
      if (code === 'timer_on') {
        const detik = Math.max(1, Math.min(600, Number(value) || 60));
        const result = await tuya.request({
          path: `/v1.0/iot-03/devices/${DEVICE_ID}/commands`,
          method: 'POST',
          body: {
            commands: [
              { code: 'countdown_1', value: detik },
              { code: 'switch_1', value: true },
            ],
          },
        });
        return res.status(200).json(result);
      }

      // Perintah DP Standar (switch_1, weather_delay, dll.)
      if (STANDARD_DPS.includes(code)) {
        const result = await tuya.request({
          path: `/v1.0/iot-03/devices/${DEVICE_ID}/commands`,
          method: 'POST',
          body: {
            commands: [{ code, value }],
          },
        });
        return res.status(200).json(result);
      }

      // Perintah DP Khusus (child_lock, web_true) via Thing Model v2.0
      const result = await tuya.request({
        path: `/v2.0/cloud/thing/${DEVICE_ID}/shadow/properties/issue`,
        method: 'POST',
        body: {
          properties: { [code]: value },
        },
      });
      return res.status(200).json(result);
    }

    // --- MODE BACA STATUS LENGKAP (GET) ---
    const [thingRes, infoRes] = await Promise.all([
      tuya.request({
        path: `/v2.0/cloud/thing/${DEVICE_ID}/shadow/properties`,
        method: 'GET',
      }),
      tuya.request({
        path: `/v1.0/iot-03/devices/${DEVICE_ID}`,
        method: 'GET',
      }),
    ]);

    const props = {};
    if (thingRes.success && thingRes.result && Array.isArray(thingRes.result.properties)) {
      thingRes.result.properties.forEach((item) => {
        props[item.code] = item.value;
      });
    }

    return res.status(200).json({
      success: thingRes.success,
      online: infoRes.success ? infoRes.result.online : false,
      name: infoRes.success ? infoRes.result.name : 'Smart Drip Irrigation',
      properties: props,
      raw_error: !thingRes.success ? thingRes.msg : null,
    });
  } catch (err) {
    return res.status(500).json({ success: false, msg: err.message });
  }
};
