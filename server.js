const express = require('express');
const path = require('path');

const app = express();
const PORT = 3000;

// Serve static files from the current directory
app.use(express.static(__dirname));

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

app.get('/graphics', (req, res) => {
  res.sendFile(path.join(__dirname, 'graphics.html'));
});


app.get('/experience', (req, res) => {
  res.sendFile(path.join(__dirname, 'experience.html'));
});

app.listen(PORT, () => {
  console.log(`ShaneLaGesse.com is running on http://localhost:${PORT}`);
});