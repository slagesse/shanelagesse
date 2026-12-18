const express = require('express');
const path = require('path');
const fs = require('fs');
const { MOUNT: STORY_MOUNT, storyRouter, blocksStaticPath } = require('./story-auth');

const app = express();
const PORT = process.env.PORT || 2121;

// Redirect HTTP to HTTPS in production
app.use((req, res, next) => {
  if (process.env.NODE_ENV === 'production' && req.headers['x-forwarded-proto'] !== 'https') {
    return res.redirect(301, 'https://' + req.headers.host + req.url);
  }
  next();
});

// Password-protected data center story (pages and data): see story-auth.js
app.use(STORY_MOUNT, storyRouter());

// Serve static files from the current directory, except the stories/ folder,
// which is only reachable through the password check above
const staticFiles = express.static(__dirname);
app.use((req, res, next) => (blocksStaticPath(req) ? res.status(404).end() : staticFiles(req, res, next)));

// API endpoint to list graphics images
app.get('/api/graphics', (req, res) => {
  const graphicsDir = path.join(__dirname, 'imgs', 'graphics', 'graphics');

  fs.readdir(graphicsDir, (err, files) => {
    if (err) {
      return res.json({ images: [] });
    }

    // Filter for image files only
    const imageFiles = files.filter(file => {
      const ext = path.extname(file).toLowerCase();
      return ['.jpg', '.jpeg', '.png', '.gif', '.webp'].includes(ext);
    });

    // Return full paths
    const imagePaths = imageFiles.map(file => `imgs/graphics/graphics/${file}`);
    res.json({ images: imagePaths });
  });
});

// API endpoint to list media images
app.get('/api/media', (req, res) => {
  const mediaDir = path.join(__dirname, 'imgs', 'graphics', 'media');

  fs.readdir(mediaDir, (err, files) => {
    if (err) {
      return res.json({ images: [] });
    }

    const imageFiles = files.filter(file => {
      const ext = path.extname(file).toLowerCase();
      return ['.jpg', '.jpeg', '.png', '.gif', '.webp'].includes(ext);
    });

    const imagePaths = imageFiles.map(file => `imgs/graphics/media/${file}`);
    res.json({ images: imagePaths });
  });
});

// Serve index.html at the root route
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

app.get('/reporting', (req, res) => {
  res.sendFile(path.join(__dirname, 'reporting.html'));
});

app.get('/code', (req, res) => {
  res.sendFile(path.join(__dirname, 'code.html'));
});

app.get('/dataviz', (req, res) => {
  res.sendFile(path.join(__dirname, 'dataviz.html'));
});

app.get('/graphics', (req, res) => {
  res.sendFile(path.join(__dirname, 'graphics.html'));
});

app.get('/resume', (req, res) => {
  res.sendFile(path.join(__dirname, 'resume.html'));
});

app.listen(PORT, () => {
  console.log(`ShaneLaGesse.com is running on http://localhost:${PORT}`);
});