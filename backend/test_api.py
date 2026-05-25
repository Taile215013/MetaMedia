import urllib.request
import json

url = "http://127.0.0.1:8000/api/extract?url=https://www.youtube.com/watch?v=dQw4w9WgXcQ"
try:
    with urllib.request.urlopen(url) as response:
        status = response.getcode()
        body = response.read().decode('utf-8')
        print(f"Status Code: {status}")
        print(f"Response: {body[:1000]}")
except Exception as e:
    print(f"Error: {e}")
