# MySQL Setup Guide for EDU TECH Chat

## Prerequisites

- MySQL Server installed (5.7 or higher)
- MySQL running and accessible
- Node.js installed

## Installation Steps

### 1. Update .env Configuration

Edit the `.env` file and configure MySQL settings:

```env
# Database Configuration
DB_TYPE=mysql

# MySQL Configuration
MYSQL_HOST=localhost
MYSQL_PORT=3306
MYSQL_USER=root
MYSQL_PASSWORD=your_mysql_password
MYSQL_DATABASE=edutech_chat
```

### 2. Create Database and Tables

Run the setup script:

```bash
node setup-mysql.js
```

This script will:

- Connect to your MySQL server
- Create the `edutech_chat` database
- Create `chats` and `messages` tables

### 3. Start the Server

```bash
npm start
```

## MySQL Connection Troubleshooting

### Issue: "Access Denied"

```
Solution: Check your MySQL username and password in .env
         Try connecting manually: mysql -h localhost -u root -p
```

### Issue: "Connection Refused"

```
Solution: Ensure MySQL is running
         macOS: brew services start mysql
         Linux: sudo service mysql start
         Windows: Start MySQL from Services
```

### Issue: "Database already exists"

```
Solution: This is normal! The setup script uses CREATE DATABASE IF NOT EXISTS
         The tables will be created or updated as needed
```

### Issue: "Access denied for user 'root'@'localhost'"

```
Solution: Update MYSQL_PASSWORD in .env file
         OR create a new MySQL user:

         mysql -u root -p
         CREATE USER 'edutech'@'localhost' IDENTIFIED BY 'password';
         GRANT ALL PRIVILEGES ON edutech_chat.* TO 'edutech'@'localhost';
         FLUSH PRIVILEGES;

         Then update .env:
         MYSQL_USER=edutech
         MYSQL_PASSWORD=password
```

## Switching Between SQLite and MySQL

### To Use SQLite (Default):

```env
DB_TYPE=sqlite
```

### To Use MySQL:

```env
DB_TYPE=mysql
MYSQL_HOST=localhost
MYSQL_USER=root
MYSQL_PASSWORD=your_password
MYSQL_DATABASE=edutech_chat
```

## Database Schema

### chats table

```
id (VARCHAR 255 PRIMARY KEY) - Chat ID
title (VARCHAR 255) - Chat title
model (VARCHAR 100) - AI model used
created_at (BIGINT) - Creation timestamp
updated_at (BIGINT) - Last update timestamp
```

### messages table

```
id (INT PRIMARY KEY AUTO_INCREMENT) - Message ID
chat_id (VARCHAR 255 FOREIGN KEY) - Reference to chat
role (ENUM) - 'user', 'assistant', or 'system'
content (LONGTEXT) - Message content
created_at (BIGINT) - Creation timestamp
```

## Backup and Restore

### Backup Database

```bash
mysqldump -u root -p edutech_chat > backup.sql
```

### Restore Database

```bash
mysql -u root -p edutech_chat < backup.sql
```

## Performance Tips

1. **Indexes**: The tables include indexes on frequently queried columns
2. **Connection Pool**: The application uses a connection pool for better performance
3. **Character Set**: UTF-8 MB4 for full emoji and international character support

## Need Help?

For issues or questions:

1. Check the .env file configuration
2. Verify MySQL is running
3. Review error messages in the console
4. Check MySQL error logs

## Additional Resources

- MySQL Documentation: https://dev.mysql.com/doc/
- Node.js mysql2: https://github.com/sidorares/node-mysql2
