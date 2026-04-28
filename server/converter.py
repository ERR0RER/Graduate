import sys
import base64
import io
import os
from pdf2image import convert_from_path

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
POPPLER_PATH = os.path.join(BASE_DIR, 'poppler', 'bin') 

if not os.path.exists(POPPLER_PATH):
    POPPLER_PATH = r'C:\poppler\poppler-24.08.0\Library\bin'

def pdf_to_base64(pdf_path):
    try:
        images = convert_from_path(
            pdf_path,
            dpi=150,
            poppler_path=POPPLER_PATH
        )
        
        if not images:
            print("PYTHON_ERROR: No pages converted", file=sys.stderr)
            return

        for i, img in enumerate(images):
            buffered = io.BytesIO()
            img.save(buffered, format="JPEG")
            img_str = base64.b64encode(buffered.getvalue()).decode('utf-8')
            
            print(f"---PAGE_START---{img_str}---PAGE_END---")
            sys.stdout.flush() 
            
    except Exception as e:
        print(f"PYTHON_ERROR: {str(e)}", file=sys.stderr)
        sys.exit(1)

if __name__ == "__main__":
    if len(sys.argv) > 1:
        pdf_to_base64(sys.argv[1])