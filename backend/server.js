require('dotenv').config({ quiet: true });
require('./src/utils/logger').captureConsole(); // before anything else logs
const app = require('./src/app');
const connectDB = require('./src/config/db');

const PORT = process.env.PORT || 5000;

// Connect to database
connectDB();

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
