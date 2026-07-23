import { useState, useEffect } from 'react'
import axios from 'axios'
import PhotoBooth from './components/PhotoBooth'
import './App.css'

function App() {
  const [message, setMessage] = useState('')
  const [backendOk, setBackendOk] = useState(false)

  useEffect(() => {
    axios.get('/api/hello')
      .then(res => {
        setMessage(res.data.message)
        setBackendOk(true)
      })
      .catch(err => {
        console.error(err)
        setMessage('เชื่อมต่อ Backend ไม่ได้ (แต่ยังใช้ถ่ายรูปได้ตามปกติ)')
      })
  }, [])

  return (
    <div className="App">
      {/* แสดงสถานะ backend เล็กๆ มุมบน (ถ้าไม่ต้องการก็ลบได้) */}
      <div style={{ 
        position: 'fixed', top: 5, right: 10, fontSize: 11, 
        color: backendOk ? '#2ecc71' : '#e74c3c', zIndex: 999 
      }}>
        {message || ''}
      </div>

      {/* Component หลักของแอพถ่ายรูป */}
      <PhotoBooth />
    </div>
  )
}

export default App