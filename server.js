const fs = require('fs');
const path = require('path');
const express = require('express');
const  OpenAI  = require('openai');
const session = require('express-session');
const bcryptjs = require('bcryptjs');
require('dotenv').config();

const app = express();
const port = 3000;

// Initialize OpenAI
const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

// Session middleware
app.use(session({
  secret: process.env.SESSION_SECRET || 'your-secret-key',
  resave: false,
  saveUninitialized: false,
  cookie: { secure: false, httpOnly: true, maxAge: 24 * 60 * 60 * 1000 }
}));

// CORS middleware
app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') {
    return res.sendStatus(200);
  }
  next();
});

// Middleware
app.use(express.static('public'));
app.use(express.json());

// Users storage
const usersFilePath = path.join(__dirname, 'data', 'users.json');
let users = [];

// Load users from file
function loadUsers() {
  try {
    if (fs.existsSync(usersFilePath)) {
      const data = fs.readFileSync(usersFilePath, 'utf8');
      users = JSON.parse(data);
    } else {
      console.log('Users file not found, creating default users');
      users = [
        {
          id: 1,
          username: 'admin',
          password: bcryptjs.hashSync('admin123', 10),
          role: 'admin',
          name: 'Admin User'
        },
        {
          id: 2,
          username: 'user',
          password: bcryptjs.hashSync('user123', 10),
          role: 'user',
          name: 'Regular User'
        }
      ];
      saveUsers();
    }
  } catch (error) {
    console.error('Error loading users:', error);
    users = [];
  }
}

// Save users to file
function saveUsers() {
  try {
    const dir = path.dirname(usersFilePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(usersFilePath, JSON.stringify(users, null, 2));
  } catch (error) {
    console.error('Error saving users:', error);
  }
}

// Load users on startup
loadUsers();

// Store conversation history per user
let conversationHistory = {};

// Middleware to check if user is authenticated
const isAuthenticated = (req, res, next) => {
  if (req.session.user) {
    next();
  } else {
    res.status(401).json({ error: 'Unauthorized' });
  }
};

// Middleware to check if user is admin
const isAdmin = (req, res, next) => {
  if (req.session.user && req.session.user.role === 'admin') {
    next();
  } else {
    res.status(403).json({ error: 'Forbidden - Admin access required' });
  }
};

// API endpoint to register a new user
app.post('/api/register', async (req, res) => {
  try {
    const { username, password, name, role, adminSecret } = req.body;

    if (!username || !password || !name) {
      return res.status(400).json({ error: 'Username, password and name are required' });
    }

    // Check username uniqueness
    const existing = users.find(u => u.username === username);
    if (existing) {
      return res.status(409).json({ error: 'Username already exists' });
    }

    // If role is admin, require ADMIN_REG_SECRET env var to match
    const userRole = role === 'admin' ? 'admin' : 'user';
    if (userRole === 'admin') {
      if (!process.env.ADMIN_REG_SECRET || adminSecret !== process.env.ADMIN_REG_SECRET) {
        return res.status(403).json({ error: 'Invalid admin registration secret' });
      }
    }

    const hashed = await bcryptjs.hash(password, 10);
    const id = users.length ? Math.max(...users.map(u => u.id)) + 1 : 1;

    const newUser = {
      id,
      username,
      password: hashed,
      role: userRole,
      name
    };

    users.push(newUser);

    // Save users to file
    saveUsers();

    // Initialize conversation history
    conversationHistory[id] = [];

    // Set session and return user (without password)
    req.session.user = { id: newUser.id, username: newUser.username, role: newUser.role, name: newUser.name };

    res.json({ success: true, user: req.session.user });
  } catch (error) {
    console.error('Register error:', error);
    res.status(500).json({ error: 'Failed to register' });
  }
});

// API endpoint to login
app.post('/api/login', async (req, res) => {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({ error: 'Username and password are required' });
    }

    // Find user
    const user = users.find(u => u.username === username);
    if (!user) {
      return res.status(401).json({ error: 'Invalid username or password' });
    }

    // Compare password using bcryptjs
    const passwordMatch = await bcryptjs.compare(password, user.password);

    if (!passwordMatch) {
      return res.status(401).json({ error: 'Invalid username or password' });
    }

    // Set session
    req.session.user = {
      id: user.id,
      username: user.username,
      role: user.role,
      name: user.name
    };

    // Initialize conversation history for this user
    if (!conversationHistory[user.id]) {
      conversationHistory[user.id] = [];
    }

    res.json({ success: true, user: req.session.user });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Failed to login' });
  }
});

// API endpoint to logout
app.post('/api/logout', (req, res) => {
  req.session.destroy((err) => {
    if (err) {
      return res.status(500).json({ error: 'Failed to logout' });
    }
    res.json({ message: 'Logged out successfully' });
  });
});

// API endpoint to get current user
app.get('/api/user', (req, res) => {
  if (req.session.user) {
    res.json({ user: req.session.user });
  } else {
    res.status(401).json({ error: 'Not authenticated' });
  }
});

// API endpoint to send message to ChatGPT (Free Access - No Authentication Required)
app.post('/api/chat', async (req, res) => {
  try {
    const userMessage = req.body.message;
    // Use guest user ID (1) for free access
    const userId = req.session.user ? req.session.user.id : 1;

    if (!userMessage) {
      return res.status(400).json({ error: 'Message is required' });
    }

    // Initialize conversation history for this user if not exists
    if (!conversationHistory[userId]) {
      conversationHistory[userId] = [];
    }

    // Add user message to history
    conversationHistory[userId].push({
      role: 'user',
      content: userMessage,
    });

    let assistantMessage;

    // Check if API key is configured and not a placeholder/test value
    const hasValidApiKey = process.env.OPENAI_API_KEY && 
                           process.env.OPENAI_API_KEY !== 'test' && 
                           process.env.OPENAI_API_KEY.length > 10;
    
    if (hasValidApiKey) {
      try {
        // Call OpenAI API
        const response = await openai.chat.completions.create({
          model: 'gpt-3.5-turbo',
          messages: conversationHistory[userId],
          temperature: 0.7,
          max_tokens: 500,
        });

        assistantMessage = response.choices[0].message.content;
      } catch (apiError) {
        console.error('OpenAI API Error:', apiError.message);
        // Fall back to mock response on API error
        assistantMessage = `I tried to use the OpenAI API but encountered an error: ${apiError.message}. Please check your API key configuration.`;
      }
    } else {
      // Mock response for testing (when API key is not configured)
      assistantMessage = `Hey! You said: "${userMessage}". This is a mock response because the OpenAI API key is not configured. Please set your OPENAI_API_KEY environment variable to enable real AI responses.`;
    }

    // Add assistant message to history
    conversationHistory[userId].push({
      role: 'assistant',
      content: assistantMessage,
    });

    res.json({ reply: assistantMessage });
  } catch (error) {
    console.error('Chat Error:', error.message);
    console.error('Stack:', error.stack);
    res.status(500).json({ error: 'Failed to get response: ' + error.message });
  }
});

// Clear conversation history (Free Access - No Authentication Required)
app.post('/api/reset', (req, res) => {
  const userId = req.session.user ? req.session.user.id : 1;
  conversationHistory[userId] = [];
  res.json({ message: 'Conversation cleared' });
});

// Get all users (Free Access - No Authentication Required)
app.get('/api/admin/users', (req, res) => {
  const userList = users.map(u => ({
    id: u.id,
    username: u.username,
    role: u.role,
    name: u.name
  }));
  res.json({ users: userList });
});

// Get conversation history (Free Access - No Authentication Required)
app.get('/api/admin/history/:userId', (req, res) => {
  const userId = parseInt(req.params.userId);
  
  res.json({
    user: { id: userId, username: 'guest', name: 'Guest User' },
    history: conversationHistory[userId] || []
  });
});

// Clear conversation history (Free Access - No Authentication Required)
app.post('/api/admin/history/:userId/clear', (req, res) => {
  const userId = parseInt(req.params.userId);
  conversationHistory[userId] = [];
  res.json({ message: 'User conversation cleared' });
});

app.listen(port, () => {
  console.log(`Chatbox server running at http://localhost:${port}`);
});
