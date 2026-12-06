# 📈 PricePulse – Product Price Tracking & Analytics Platform

PricePulse is a full-stack web application designed to monitor product prices, analyze historical pricing trends, and provide insights that help users make smarter purchasing decisions.

The application combines a modern React frontend with a FastAPI backend and PostgreSQL database to deliver a seamless and data-driven price tracking experience.

## 🚀 Features

- 📊 **Price Analytics Dashboard** – Visualize product pricing information and key statistics.
- 📉 **Price History Tracking** – Monitor changes in product prices over time.
- 🔍 **Product Price Analysis** – Analyze product pricing data to identify trends.
- 📈 **Interactive Data Visualization** – Present pricing insights through interactive charts.
- ⚡ **RESTful API** – Efficient backend API built using FastAPI.
- 🗄️ **Database Integration** – Manage and store product data using PostgreSQL and SQLAlchemy.
- 💻 **Responsive UI** – Modern frontend built with React and TypeScript.
- ☁️ **Cloud Deployment** – Application deployment using Render.

## 🛠️ Tech Stack

| Category | Technologies |
|---|---|
| Frontend | React, TypeScript (TSX) |
| Backend | Python, FastAPI |
| Database | PostgreSQL, Supabase |
| ORM | SQLAlchemy |
| Data Visualization | Interactive Charts |
| Deployment | Render |
| API | REST API |

## 🏗️ System Architecture

```text
          User
           |
           v
   React + TypeScript
      (Frontend)
           |
           v
      FastAPI
      (Backend)
           |
           v
     SQLAlchemy
           |
           v
  PostgreSQL / Supabase
           |
           v
 Product Data & Analytics
```

## 📂 Project Structure

```text
PricePulse/
│
├── frontend/          # React + TypeScript frontend
│
├── backend/           # FastAPI backend
│
├── requirements.txt   # Python dependencies
│
├── README.md          # Project documentation
│
└── ...
```

## ⚙️ Installation & Setup

### 1. Clone the Repository

```bash
git clone https://github.com/Kky2004/PricePulse.git
cd PricePulse
```

### 2. Backend Setup

Create a virtual environment:

```bash
python -m venv venv
```

Activate the virtual environment.

**Windows:**

```bash
venv\Scripts\activate
```

Install dependencies:

```bash
pip install -r requirements.txt
```

Configure the required environment variables for the database connection.

Start the FastAPI server:

```bash
uvicorn main:app --reload
```

### 3. Frontend Setup

Navigate to the frontend directory:

```bash
cd frontend
```

Install dependencies:

```bash
npm install
```

Start the frontend:

```bash
npm run dev
```

## 🌐 Application Links

- **GitHub Repository:** [PricePulse](https://github.com/Kky2004/PricePulse)
- **Live Demo:** Add your Render deployment URL here.
- **API Documentation:** `http://localhost:8000/docs`

## 🎯 Project Objective

The primary objective of PricePulse is to develop a data-driven price tracking platform that combines backend API development, database management, and frontend visualization to simplify product price analysis.

This project demonstrates practical experience in full-stack development, REST API design, database integration, and deployment.

## 👩‍💻 Author

**Khushboo Kumari**

B.Tech – MITADT University

[GitHub](https://github.com/Kky2004)

[LinkedIn](https://www.linkedin.com/in/khushboo-kumari-yadav-28333a2a2/)
