import os from 'node:os'

const port = process.env.PORT || '3000'
const interfaces = os.networkInterfaces()

const lanAddresses = Object.values(interfaces)
  .flatMap((items) => items ?? [])
  .filter((item) => item.family === 'IPv4' && !item.internal)
  .map((item) => item.address)

console.log('')
console.log('개발 서버 접속 주소')
console.log(`- 내 컴퓨터: http://localhost:${port}`)

if (lanAddresses.length > 0) {
  for (const address of lanAddresses) {
    console.log(`- 다른 컴퓨터/모바일: http://${address}:${port}`)
  }
} else {
  console.log('- 다른 컴퓨터/모바일: 네트워크 IP를 찾지 못했습니다')
}

console.log('')
