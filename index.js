//imported modules
const express = require("express");
const app = express();
const path = require("path");

const posts = require("./models/posts.js");
const userModel = require("./models/users.js");
const rooms = require("./models/rooms.js");

const sessions = require("express-session");
const cookieParser = require("cookie-parser");
const multer = require("multer");


// EJS setup

app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));


// Session, lasting 24 bours

const sessionAge = 24 * 60 * 60 * 1000;
app.use(
  sessions({
    secret: "my own secret phrase",
    cookie: { maxAge: sessionAge },
    resave: false,
    saveUninitialized: false,
  })
);

app.use(express.static("public"));
app.use(express.urlencoded({ extended: false }));
app.use(cookieParser());

// Serve the files  (audio + wall textures)
app.use("/upload", express.static(path.join(__dirname, "upload")));

//  Serve models (landing page)
app.use("/models", express.static(path.join(__dirname, "models")));

//  Serve Bootstrap from node_modules (you installed it)
app.use(
  "/bootstrap",
  express.static(path.join(__dirname, "node_modules/bootstrap/dist"))
);


// MULTER API for  audio and image uploads)



// generic storage audio upload uses this
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, "upload/"),
  filename: (req, file, cb) =>
    cb(null, Date.now() + path.extname(file.originalname)),
});
const upload = multer({ storage });

// image storage so that the wall texture upload can use this
const imgStorage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, "upload/"),
  filename: (req, file, cb) =>
    cb(null, "wall_" + Date.now() + path.extname(file.originalname)),
});

const uploadImage = multer({
  storage: imgStorage,
  limits: { fileSize: 8 * 1024 * 1024 }, // 8MB
  fileFilter: (req, file, cb) => {
    const allowedExt = new Set([".png", ".jpg", ".jpeg", ".webp"]);
    const ext = path.extname(file.originalname || "").toLowerCase();

    const okByExt = allowedExt.has(ext);
    const okByMime =
      file.mimetype === "image/png" ||
      file.mimetype === "image/jpeg" ||
      file.mimetype === "image/webp" ||
      file.mimetype === "image/jpg";

    if (okByExt || okByMime) return cb(null, true);
    return cb(
      new Error("Only png/jpg/jpeg/webp allowed (wall texture)."),
      false
    );
  },
});

// upload error handler
app.use((err, req, res, next) => {
  if (!err) return next();

  console.error(" Error:", err);

  if (err.code === "LIMIT_FILE_SIZE") {
    return res.status(400).send("File too large. Max 8MB.");
  }

  return res.status(400).send(err.message || "Upload failed.");
});

// MongoDB

require("dotenv").config();
const mongoose = require("mongoose");

const mongoDBPassword = process.env.MONGODB_PASSWORD;
const mongoDBUser = process.env.MONGODB_USERNAME;
const mongoDBAppName = process.env.MONGODB_MYAPPNAME;

const connectionString = `mongodb+srv://${mongoDBUser}:${mongoDBPassword}@cluster0.lpfnqqx.mongodb.net/${mongoDBAppName}?retryWrites=true&w=majority`;

mongoose
  .connect(connectionString)
  .then(() => console.log(" Connected to MongoDB:", mongoose.connection.name))
  .catch((err) => console.log(" MongoDB connection error:", err));


// Authentication functions

function checkLoggedIn(req, res, next) {
  if (req.session?.username) return next();
  return res.redirect("/login?reason=expired");
}

function checkAdmin(req, res, next) {
  if (!req.session?.username) return res.redirect("/login");
  if (req.session.isAdmin !== true) return res.status(403).render("notallowed");
  next();
}


// ROUTES


// Landing page 3D room model 
app.get("/landing_page", (req, res) => res.render("landing_page"));

// Dashboard, with 3D model
app.get("/app", checkLoggedIn, (req, res) => {
  res.render("app", { username: req.session.username });
});

app.get("/getposts", async (req, res) => {
  res.json({ posts: await posts.getLastNPosts() });
});

app.post("/newpost", checkLoggedIn, async (req, res) => {
  await posts.addPost(req.body.message, req.session.username);
  res.redirect("/app");
});

// Profile, for social set up
app.get("/profile", checkLoggedIn, async (req, res) => {
  const user = await userModel.getUser(req.session.username);
  res.render("profile", { user, username: req.session.username });
});

app.post("/profile", checkLoggedIn, async (req, res) => {
  await userModel.updateName(
    req.session.username,
    req.body.firstname,
    req.body.lastname
  );
  res.redirect("/profile");
});

// login
app.get("/login", (req, res) => res.render("login"));

app.post("/login", async (req, res) => {
  const valid = await userModel.checkUser(req.body.username, req.body.password);
  if (!valid) return res.render("login_failed");

  const user = await userModel.getUser(req.body.username);
  req.session.username = user.username;
  req.session.isAdmin = user.isAdmin;

  res.redirect("/app");
});

// register
app.get("/register", (req, res) => res.render("register"));

app.post("/register", async (req, res) => {
  const { username, password, firstname, lastname, adminCode } = req.body;
  const isAdmin = adminCode === process.env.ADMIN_SECRET;

  const ok = await userModel.addUser(
    username,
    password,
    firstname,
    lastname,
    isAdmin
  );
  if (!ok) return res.render("registration_failed");

  req.session.username = username;
  req.session.isAdmin = isAdmin;

  res.redirect("/app");
});

// logout
app.get("/logout", checkLoggedIn, (req, res) =>
  res.render("logout", { username: req.session.username })
);

app.post("/logout", (req, res) => {
  req.session.destroy();
  res.redirect("/login");
});


// Upload audio

app.get("/upload", checkLoggedIn, (req, res) => {
  res.render("upload", { username: req.session.username });
});

app.post(
  "/upload-audio",
  checkLoggedIn,
  upload.single("audio"),
  (req, res) => {
    if (!req.file) return res.status(400).send("No file uploaded");
    res.redirect(`/visualizer/${req.file.filename}`);
  }
);

app.get("/visualizer/:file", checkLoggedIn, (req, res) => {
  res.render("visualizer", {
    filename: req.params.file,
    username: req.session.username,
  });
});


// Room creation

app.get("/create_room", checkLoggedIn, (req, res) =>
  res.render("create_room", { username: req.session.username })
);

// create_room accepts an image upload as a wallTextureImage
app.post(
  "/create_room",
  checkLoggedIn,
  uploadImage.single("wallTextureImage"),
  async (req, res) => {
//parameters for visual object configuration 
    const visuals = {
      camRadius: Number(req.body.camRadius ?? 150),
      camSpeed: Number(req.body.camSpeed ?? 0.55),
      waveIntensity: Number(req.body.waveIntensity ?? 1.0),
      tubeSpin: Number(req.body.tubeSpin ?? 0.004),

      roomColor: req.body.roomColor ?? "#1827b8",
      textColor: req.body.textColor ?? "#d9ff3f",
      tubeColor: req.body.tubeColor ?? "#ff4f6a",

      // new audio colour controls for the wave (saved to DB)
      // put into 4 bands
      floorBassColor: req.body.floorBassColor ?? "#264cff",
      floorLowMidColor: req.body.floorLowMidColor ?? "#d9ff3f",
      floorHighMidColor: req.body.floorHighMidColor ?? "#ffe94a",
      floorTrebleColor: req.body.floorTrebleColor ?? (req.body.tubeColor ?? "#ff4f6a"),

      //  push wave  plane down to room floor so you can’t see below
      floorBaseY: -67.0,

      ambient: Number(req.body.ambient ?? 0.35),
      keyLight: Number(req.body.keyLight ?? 1.0),
      rimLight: Number(req.body.rimLight ?? 1.5),

      wallTextureImage: req.file ? req.file.filename : null,
    };

    const brandText = req.body.brandText || "WELCOME TO SONIQ SPACE";

    const newRoom = await rooms.createRoom(
      req.body.roomName,
      req.session.username,
      visuals,
      brandText
    );

    res.redirect(`/created_room/${newRoom._id}`);
  }
);


app.get("/created_room/:id", checkLoggedIn, async (req, res) => {
  const room = await rooms.getRoom(req.params.id);
  if (!room) return res.send("Room not found");

  res.render("created_room", {
    visuals: room.visuals || {},
    brandText: room.brandText || "WELCOME TO SONIQ SPACE",
    roomName: room.roomName,
    username: req.session.username,
  });
});


//  VIEW SAVED ROOMS
// 
app.get("/my_rooms", checkLoggedIn, async (req, res) => {
  // async function to get user login status
  // If not, return the rooms.js patch 
  const myRooms = (await rooms.getRoomsByUser?.(req.session.username)) || [];

  res.render("my_rooms", {
    username: req.session.username,
    rooms: myRooms,
  });
});

// Export PAGE you already have export_room.ejs)
app.get("/export_room", checkLoggedIn, async (req, res) => {
  // Optional: pass your rooms list into export_room.ejs
  const myRooms = (await rooms.getRoomsByUser?.(req.session.username)) || [];

  res.render("export_room", {
    username: req.session.username,
    rooms: myRooms,
  });
});

// Export JSON download recommended route
// /export_room/:id downloads room JSON
app.get("/export_room/:id", checkLoggedIn, async (req, res) => {
  const room = await rooms.getRoom(req.params.id);
  if (!room) return res.status(404).send("Room not found");

  // Only allow exporting your own rooms basic protection
  if (room.username && room.username !== req.session.username) {
    return res.status(403).send("Not allowed");
  }

  res.setHeader("Content-Type", "application/json");
  res.setHeader(
    "Content-Disposition",
    `attachment; filename="soniq-room-${room._id}.json"`
  );

  res.send(JSON.stringify(room, null, 2));
});

// 
// START SERVER
// 
app.listen(3000, () => console.log(" listening on port 3000"));
