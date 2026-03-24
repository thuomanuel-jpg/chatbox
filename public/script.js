// Free Access Chatbot - No Authentication Required

// Dashboard elements
const dashboardPage = document.getElementById('dashboardPage');
const dashboardSidebar = document.querySelector('.dashboard-sidebar');
const newChatBtn = document.getElementById('newChatBtn');
const historyBtn = document.getElementById('historyBtn');
const settingsBtn = document.getElementById('settingsBtn');
const welcomeSection = document.getElementById('welcomeSection');
const chatSection = document.getElementById('chatSection');
const historySection = document.getElementById('historySection');
const settingsSection = document.getElementById('settingsSection');
const startChatBtn = document.getElementById('startChatBtn');
const closeChatBtn = document.getElementById('closeChatBtn');
const welcomeName = document.getElementById('welcomeName');
const sidebarUserName = document.getElementById('sidebarUserName');
const userInitial = document.getElementById('userInitial');
const settingsUsername = document.getElementById('settingsUsername');
const settingsRole = document.getElementById('settingsRole');
const pageTitle = document.getElementById('pageTitle');
const clearChatBtn = document.getElementById('clearChatBtn');

// Chat elements
const userInputDashboard = document.getElementById('userInputDashboard');
const sendBtnDashboard = document.getElementById('sendBtnDashboard');
const chatboxDashboard = document.getElementById('chatboxDashboard');
const historyContent = document.getElementById('historyContent');

// Current user (always logged in for free access)
let currentUser = {
  id: 1,
  username: 'guest',
  role: 'user',
  name: 'Guest User'
};

// Initialize on page load
window.addEventListener('DOMContentLoaded', () => {
  // Ensure all DOM elements are loaded
  dashboardPage.style.display = 'flex';
  updateDashboardForLoggedInUser(currentUser);
  
  // Setup event listeners after DOM is ready
  if (sendBtnDashboard) {
    sendBtnDashboard.addEventListener('click', sendMessageDashboard);
  }
  if (userInputDashboard) {
    userInputDashboard.addEventListener('keypress', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        sendMessageDashboard();
      }
    });
  }
  if (newChatBtn) {
    newChatBtn.addEventListener('click', () => {
      showDashboardSection('chat');
    });
  }
  if (historyBtn) {
    historyBtn.addEventListener('click', () => {
      showDashboardSection('history');
    });
  }
  if (settingsBtn) {
    settingsBtn.addEventListener('click', () => {
      showDashboardSection('settings');
    });
  }
  if (startChatBtn) {
    startChatBtn.addEventListener('click', () => {
      showDashboardSection('chat');
    });
  }
  if (closeChatBtn) {
    closeChatBtn.addEventListener('click', () => {
      showDashboardSection('welcome');
    });
  }
  if (clearChatBtn) {
    clearChatBtn.addEventListener('click', async () => {
      try {
        await fetch('/api/reset', { method: 'POST', credentials: 'include' });
        chatboxDashboard.innerHTML =
          '<div class="message bot-message"><p>Hello! I\'m your AI assistant. How can I help you today?</p></div>';
        userInputDashboard.value = '';
        userInputDashboard.focus();
      } catch (error) {
        console.error('Error clearing chat:', error);
      }
    });
  }
});

// Dashboard Functions
function updateDashboardForLoggedInUser(user) {
  try {
    // Show sidebar
    if (dashboardSidebar) dashboardSidebar.style.display = 'flex';
    
    // Update top bar
    if (pageTitle) pageTitle.textContent = 'AI Assistant';
    
    // Set user info on sidebar
    if (welcomeName) welcomeName.textContent = user.name;
    if (sidebarUserName) sidebarUserName.textContent = user.name;
    if (settingsUsername) settingsUsername.textContent = user.username;
    if (settingsRole) settingsRole.textContent = user.role;
    
    const initial = user.name.charAt(0).toUpperCase();
    if (userInitial) userInitial.textContent = initial;
    
    showDashboardSection('welcome');
  } catch (error) {
    console.error('Error in updateDashboardForLoggedInUser:', error);
  }
}

function showDashboardSection(section) {
  // Hide all sections by removing active class
  if (welcomeSection) welcomeSection.classList.remove('active');
  if (chatSection) chatSection.classList.remove('active');
  if (historySection) historySection.classList.remove('active');
  if (settingsSection) settingsSection.classList.remove('active');

  // Remove active class from all buttons
  document.querySelectorAll('.nav-btn').forEach(btn => btn.classList.remove('active'));

  // Show selected section and highlight button
  switch(section) {
    case 'welcome':
      if (welcomeSection) welcomeSection.classList.add('active');
      if (pageTitle) pageTitle.textContent = 'Welcome to AI Assistant';
      break;
    case 'chat':
      if (chatSection) chatSection.classList.add('active');
      if (newChatBtn) newChatBtn.classList.add('active');
      if (pageTitle) pageTitle.textContent = 'Chat with AI';
      if (userInputDashboard) userInputDashboard.focus();
      break;
    case 'history':
      if (historySection) historySection.classList.add('active');
      if (historyBtn) historyBtn.classList.add('active');
      if (pageTitle) pageTitle.textContent = 'Conversation History';
      loadUserHistory();
      break;
    case 'settings':
      if (settingsSection) settingsSection.classList.add('active');
      if (settingsBtn) settingsBtn.classList.add('active');
      if (pageTitle) pageTitle.textContent = 'Settings';
      break;
  }
}

// Chat Functions
async function sendMessageDashboard() {
  const message = userInputDashboard.value.trim();
  if (!message) return;

  // Display user message
  displayMessage(message, 'user', chatboxDashboard);
  userInputDashboard.value = '';
  sendBtnDashboard.disabled = true;

  // Show loading state
  const loadingDiv = document.createElement('div');
  loadingDiv.className = 'message bot-message';
  loadingDiv.innerHTML = '<p class="loading">AI is thinking...</p>';
  chatboxDashboard.appendChild(loadingDiv);
  scrollToBottom(chatboxDashboard);

  try {
    // Send message to server
    const response = await fetch('http://localhost:3000/api/chat', {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ message }),
    });

    if (!response.ok) {
      throw new Error('Failed to get response');
    }

    const data = await response.json();
    const reply = data.reply;

    // Remove loading message
    loadingDiv.remove();

    // Display bot message
    displayMessage(reply, 'bot', chatboxDashboard);
  } catch (error) {
    console.error('Error:', error);
    if (loadingDiv && loadingDiv.parentNode) {
      loadingDiv.innerHTML =
        '<p class="loading">Sorry, something went wrong. Please try again.</p>';
    }
  } finally {
    sendBtnDashboard.disabled = false;
    userInputDashboard.focus();
  }
}

function displayMessage(message, sender, container = chatboxDashboard) {
  const messageDiv = document.createElement('div');
  messageDiv.className = `message ${sender}-message`;

  const messageParagraph = document.createElement('p');
  messageParagraph.textContent = message;

  messageDiv.appendChild(messageParagraph);
  container.appendChild(messageDiv);

  scrollToBottom(container);
}

function scrollToBottom(container) {
  container.scrollTop = container.scrollHeight;
}

async function loadUserHistory() {
  try {
    historyContent.innerHTML = '<p class="loading">Loading history...</p>';
    
    const response = await fetch(`/api/admin/history/${currentUser.id}`, { credentials: 'include' });
    if (!response.ok) {
      throw new Error('Failed to load history');
    }

    const data = await response.json();
    const history = data.history;

    if (history.length === 0) {
      historyContent.innerHTML = '<p class="empty-state">No conversation history yet. Start a new chat to begin!</p>';
    } else {
      historyContent.innerHTML = history.map(msg => `
        <div class="history-item ${msg.role}">
          <div class="history-timestamp">${msg.role === 'user' ? 'You' : 'Assistant'}</div>
          <p>${msg.content}</p>
        </div>
      `).join('');
    }
  } catch (error) {
    console.error('Error loading history:', error);
    historyContent.innerHTML = '<p class="error">Failed to load history</p>';
  }
}