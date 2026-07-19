# EDU TECH Chat - AI-Powered Chat Application with MySQL Support

A modern, feature-rich chat application powered by Pollinations AI with support for both **SQLite** and **MySQL** databases.

![EDU TECH](https://img.magnific.com/free-vector/sci-fi-artificial-intelligence-tech-concept-background-design_1017-50175.jpg?semt=ais_hybrid&w=740&q=80)

## 🌟 Features

- **AI Chat**: Powered by Pollinations AI (free, no API key required)
- **Multiple AI Models**: OpenAI, Mistral, LLaMA, DeepSeek, Gemini, Qwen, and more
- **File Upload & Analysis**: Upload documents (PDF, TXT, JSON, CSV) or images for AI analysis
- **Image Generation**: Generate images from text descriptions
- **Chat History**: Persistent conversation history
- **Database Options**: SQLite (default) or MySQL
- **Real-time Streaming**: Stream AI responses in real-time
- **Responsive Design**: Works on desktop and mobile
- **Educational Focus**: Specialized in education and technology topics

## 🚀 Quick Start

### Prerequisites

- Node.js (v14 or higher)
- MySQL (optional, SQLite is default)

### Installation

```bash
# Clone or navigate to the project
cd ai-chat

# Install dependencies
npm install

# Configure (optional - use for MySQL)
cp .env.example .env
# Edit .env and configure database settings
```

### Running with SQLite (Default)

```bash
npm start
```

The application will run on `http://localhost:3000`

### Running with MySQL

1. **Configure .env file:**

```env
DB_TYPE=mysql
MYSQL_HOST=localhost
MYSQL_PORT=3306
MYSQL_USER=root
MYSQL_PASSWORD=your_password
MYSQL_DATABASE=edutech_chat
```

2. **Run the setup script:**

```bash
npm run setup-mysql
```

3. **Start the server:**

```bash
npm start
```

## 📋 Configuration

### Environment Variables (.env)

```env
# Server
PORT=3000
DEFAULT_MODEL=openai

# AI Settings
TEMPERATURE=0.7
MAX_TOKENS=4096

# Database (sqlite or mysql)
DB_TYPE=sqlite

# MySQL Settings (if DB_TYPE=mysql)
MYSQL_HOST=localhost
MYSQL_PORT=3306
MYSQL_USER=root
MYSQL_PASSWORD=
MYSQL_DATABASE=edutech_chat
```

## 🗂️ Project Structure

```
ai-chat/
├── app.js              # Frontend chat logic
├── server.js           # Express backend server
├── db.js              # SQLite database layer
├── db-mysql.js        # MySQL database layer
├── setup-mysql.js     # MySQL initialization script
├── index.html         # Frontend HTML
├── style.css          # Styling
├── package.json       # Dependencies
├── .env               # Configuration
└── data/              # SQLite database files
```

## 🎯 Usage

### Chat Features

1. **Type Messages**: Send messages to EDU TECH AI
2. **Upload Files**: Click the upload button to analyze documents or images
3. **Generate Images**: Click the image button and describe what you want
4. **Chat History**: All conversations are saved automatically
5. **Model Selection**: Choose from multiple AI models in the sidebar

### Supported File Types

- **Documents**: PDF, TXT, DOC, DOCX, JSON, CSV
- **Images**: JPG, PNG, GIF

## 🛠️ Development

### Run in Development Mode

```bash
npm run dev
```

This uses `nodemon` for automatic restart on file changes.

### API Endpoints

| Method | Endpoint                  | Description            |
| ------ | ------------------------- | ---------------------- |
| GET    | `/api/health`             | Health check           |
| GET    | `/api/chats`              | List all chats         |
| POST   | `/api/chats`              | Create new chat        |
| GET    | `/api/chats/:id`          | Get chat with messages |
| PATCH  | `/api/chats/:id`          | Rename chat            |
| DELETE | `/api/chats/:id`          | Delete chat            |
| DELETE | `/api/chats/:id/messages` | Clear messages         |
| POST   | `/api/chats/:id/messages` | Add message            |
| POST   | `/api/chat`               | Stream AI response     |

## 🗄️ Database

### SQLite (Default)

- File-based, no setup required
- Stored in `data/edutech.db`
- Perfect for development and small deployments

### MySQL

- Full relational database
- Ideal for production deployments
- Better performance with scaling
- See [MYSQL_SETUP.md](./MYSQL_SETUP.md) for detailed instructions

### Database Schema

**chats table:**

- `id` (VARCHAR 255) - Chat identifier
- `title` (VARCHAR 255) - Chat title
- `model` (VARCHAR 100) - AI model used
- `created_at` (BIGINT) - Creation timestamp
- `updated_at` (BIGINT) - Last update timestamp

**messages table:**

- `id` (INT) - Message identifier
- `chat_id` (VARCHAR 255) - Reference to chat
- `role` (ENUM) - 'user', 'assistant', or 'system'
- `content` (LONGTEXT) - Message content
- `created_at` (BIGINT) - Creation timestamp

## 🎓 AI Models Available

- **OpenAI**: GPT-based models
- **OpenAI Large**: Enhanced reasoning
- **Mistral**: High-speed inference
- **Mistral Large**: Advanced capabilities
- **LLaMA 3.3 70B**: Open-source large model
- **DeepSeek**: Optimized performance
- **DeepSeek-R1**: Reasoning mode
- **Gemini 2.0**: Google's latest model
- **Gemini 2.0 Thinking**: Extended thinking mode
- **Qwen 2.5 Coder**: Code generation specialist

## 🚀 Deployment

### Production Checklist

1. ✅ Use MySQL for production databases
2. ✅ Set secure environment variables
3. ✅ Enable CORS for your domain
4. ✅ Use HTTPS for deployment
5. ✅ Regular database backups
6. ✅ Monitor API usage
7. ✅ Set up error logging

### Deploy to Heroku

```bash
heroku login
heroku create your-app-name
git push heroku main
```

## 🔧 Troubleshooting

### MySQL Connection Issues

- Verify MySQL is running
- Check .env credentials
- Run `npm run setup-mysql` again
- See [MYSQL_SETUP.md](./MYSQL_SETUP.md)

### Chat Not Saving

- Check database connection
- Verify .env settings
- Check browser console for errors
- Restart the server

### Images Not Generating

- Check internet connection
- Verify prompt is descriptive
- Try a different description
- Check browser console for errors

## 📝 License

MIT License - Feel free to use and modify

## 👨‍💻 Author

Created for educational purposes with ❤️

## 🤝 Contributing

Contributions are welcome! Please feel free to:

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Submit a pull request

## 📞 Support

For issues, questions, or suggestions:

1. Check the documentation files
2. Review error messages carefully
3. Check the console logs
4. Restart the server and try again

## 🎉 Enjoy!

Start chatting with EDU TECH AI today! 🚀
