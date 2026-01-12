const mongoose = require("mongoose");

const roomSchema = new mongoose.Schema({
  roomName: { type: String, required: true },
  createdBy: { type: String, required: true },
  createdAt: { type: Date, default: Date.now },

  brandText: { type: String, default: "WELCOME TO SONIQ SPACE" },

  visuals: {
    camRadius: { type: Number, default: 150 },
    camSpeed: { type: Number, default: 0.55 },
    waveIntensity: { type: Number, default: 1.0 },

    roomColor: { type: String, default: "#1827b8" },
    textColor: { type: String, default: "#d9ff3f" },

    // keep for other accents if you still use them
    tubeColor: { type: String, default: "#ff4f6a" },

    // ✅ Audio Plane (4 colour stops used in the continuous gradient)
    floorBassColor: { type: String, default: "#264cff" },
    floorLowMidColor: { type: String, default: "#d9ff3f" },
    floorHighMidColor: { type: String, default: "#ffe94a" },
    floorTrebleColor: { type: String, default: "#ff4f6a" },

    // ✅ sits on the room floor (room bottom is -70 for a 140 tall box)
    floorBaseY: { type: Number, default: -67.0 },

    ambient: { type: Number, default: 0.35 },
    keyLight: { type: Number, default: 1.0 },
    rimLight: { type: Number, default: 1.5 },

    wallTextureImage: { type: String, default: null },
  },
});

const Room = mongoose.model("Room", roomSchema);

async function createRoom(roomName, username, visuals = {}, brandText) {
  const room = new Room({
    roomName,
    createdBy: username,
    visuals,
    brandText,
  });

  const saved = await room.save();
  console.log("✅ ROOM SAVED:", saved._id);
  return saved;
}

async function getRoom(id) {
  return await Room.findById(id);
}

async function getRoomsByUser(username) {
  return await Room.find({ createdBy: username }).sort({ createdAt: -1 });
}

module.exports = {
  createRoom,
  getRoom,
  getRoomsByUser,
};
