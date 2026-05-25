import urllib.request
import json

url = "http://127.0.0.1:8000/api/extract?url=https://www.youtube.com/watch?v=RDTuiDaVFdY"
try:
    with urllib.request.urlopen(url) as response:
        status = response.getcode()
        body = response.read().decode('utf-8')
        print(f"Status Code: {status}")
        print(f"Response: {body}")
except urllib.error.HTTPError as e:
    print(f"HTTP Error: {e.code} - {e.read().decode('utf-8')}")
except Exception as e:
    print(f"Error: {e}")
