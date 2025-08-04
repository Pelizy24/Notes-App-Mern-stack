require("dotenv").config();
const config = require("./config.json");
const mongoose = require("mongoose");

mongoose.connect(config.connectionString);

const User = require("./models/user.models");
const Note = require("./models/note.model");

const express = require("express");
const cors = require("cors");
const app = express();

const jwt = require("jsonwebtoken");
const { authenticationToken } = require("./utilities");

app.use(express.json());

app.use(
  cors({
    origin: "*",
  })
);

app.get("/", (req, res) => {
  res.json({ data: "hello" });
});

//complete backend

// Create Account
app.post("/create-account", async (req, res) => {
  const body = req.body;

  if (!body) {
    return res.status(400).json({ error: true, message: "body required" });
  }

  if (!body.fullName) {
    return res
      .status(400)
      .json({ error: true, message: "FullName is required" });
  }
  if (!body.email) {
    return res.status(400).json({ error: true, message: "Email is required" });
  }

  if (!body.password) {
    return res
      .status(400)
      .json({ error: true, message: "Password is required" });
  }

  const isUser = await User.findOne({ email: body.email });
  if (isUser) {
    return res.json({
      error: true,
      message: "User Already exist",
    });
  }

  const user = new User({
    fullName: body.fullName,
    email: body.email,
    password: body.password,
  });

  await user.save();

  const accessToken = jwt.sign({ user }, process.env.ACCESS_TOKEN_SECRET, {
    expiresIn: "36000m",
  });

  return res.json({
    error: false,
    user,
    accessToken,
    message: "Registration succesful",
  });
});
//login
app.post("/login", async (req, res) => {
  const body = req.body;

  if (!body) {
    return res.status(400).json({ message: "body is required" });
  }

  if (!body.email) {
    return res.status(400).json({ message: "Email is required" });
  }

  if (!body.password) {
    return res.status(400).json({ message: "Password is required" });
  }

  const { email, password } = body;

  const userInfo = await User.findOne({ email });
  if (!userInfo) {
    return res.status(400).json({ message: "User not found" });
  }
  if (userInfo.email == email && userInfo.password == password) {
    const user = { user: userInfo };
    const accessToken = jwt.sign(user, process.env.ACCESS_TOKEN_SECRET, {
      expiresIn: "36000m",
    });
    return res.json({
      error: false,
      message: "Login Succesful",
      email,
      accessToken,
    });
  } else {
    return res.status(400).json({
      error: true,
      message: "Invalid Credentials",
    });
  }
});

// get-user
app.get("/get-user", authenticationToken, async (req, res) => {
  const { user } = req.user;
  const isUser = await User.findOne({ _id: user._id });

  if (!isUser) {
    return res.status(401);
  }

  return res.json({
    user: {
      fullName: isUser.fulName,
      email: isUser.email,
      _id: isUser._id,
      createdOn: isUser.createdOn,
    },
    message: "",
  });
});

// add-Notes
app.post("/add-note", authenticationToken, async (req, res) => {
  const body = req.body;
  const { user } = req.user;

  if (!body) {
    return res.status(400).json({
      error: true,
      message: "Body is required",
    });
  }

  if (!body.title) {
    return res.status(400).json({
      error: true,
      message: "Title is required",
    });
  }
  if (!body.content) {
    return res.status(400).json({
      error: true,
      message: "Content is required",
    });
  }
  try {
    const note = new Note({
      title: body.title,
      content: body.content,
      tags: body.tags || [],
      userId: user._id,
    });

    await note.save();

    return res.json({
      error: false,
      note,
      message: "Note added succesfully",
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({
      error: true,
      message: "Internal Service Error",
    });
  }
});

//edit-notes
app.put("/edit-note/:noteId", authenticationToken, async (req, res) => {
  const body = req.body;
  const noteId = req.params.noteId;

  if (!body) {
    return res.status(400).json({
      error: true,
      message: "Body is required",
    });
  }

  if (!body.title && !body.content && !body.tags) {
    return res
      .status(400)
      .json({ error: true, message: "No changes Provided" });
  }

  const { title, content, tags, isPinned } = body;
  try {
    const note = await Note.findOne({
      _id: noteId,
      userId: req.user.user._id,
    });
    if (!note) {
      return res.status(400).json({ error: true, message: "Notes not found" });
    }
    if (title) note.title = title;
    if (content) note.content = content;
    if (tags) note.tags = tags;
    if (isPinned) note.isPinned = isPinned;

    await note.save();

    return res.json({
      error: false,
      note,
      message: "Notes Updated Succesfully",
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({
      error: true,
      message: "internal service Error",
    });
  }
});

//get-notes
app.get("/get-all-notes", authenticationToken, async (req, res) => {
  const { user } = req.user;

  try {
    const notes = await Note.find({ userId: user._id }).sort({ isPinned: -1 });
    return res.json({
      error: false,
      notes,
      message: "All notes retrieved succesfully",
    });
  } catch (error) {
    return res.status(500).json({
      error: true,
      messae: "Internal service Error",
    });
  }
});

//delete-notes
app.delete("/delete-notes/:noteId", authenticationToken, async (req, res) => {
  const noteId = req.params.noteId;
  const { user } = req.user;

  try {
    const note = await Note.findOne({ _id: noteId, userId: user._id });

    if (!note) {
      return res.status(404).json({
        error: true,
        message: "Note not found",
      });
    }
    await Note.deleteOne({ _id: noteId, userId: user._id });

    return res.json({ error: false, message: "Notes deleted Succesfully" });
  } catch (error) {
    return res.status(500).json({
      error: true,
      message: "Internal service error",
    });
  }
});

//Update isPinned Value;
app.put(
  "/update-notes-pinned/:noteId",
  authenticationToken,
  async (req, res) => {
    const body = req.body;
    const noteId = req.params.noteId;

    if (!body) {
      return res.status(400).json({
        error: true,
        message: "Body is required",
      });
    }

    if (
      !body.title &&
      !body.content &&
      !body.tags &&
      body.isPinned === undefined
    ) {
      return res
        .status(400)
        .json({ error: true, message: "No changes Provided" });
    }

    const { isPinned } = body;
    try {
      const note = await Note.findOne({
        _id: noteId,
        userId: req.user.user._id,
      });
      if (!note) {
        return res
          .status(400)
          .json({ error: true, message: "Notes not found" });
      }

      if (isPinned !== undefined) note.isPinned = isPinned;

      await note.save();

      return res.json({
        error: false,
        note,
        message: "Notes Updated Succesfully",
      });
    } catch (error) {
      console.error(error);
      return res.status(500).json({
        error: true,
        message: "internal service Error",
      });
    }
  }
);

app.listen(8000);

module.exports = app;
