import sys
import base64
import io
import os
import fitz
from pdf2image import convert_from_path

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
POPPLER_PATH = os.path.join(BASE_DIR, 'poppler', 'bin') 
MAX_PAGES = 100
MAX_IMAGES_PER_PAGE = 50

if not os.path.exists(POPPLER_PATH):
    POPPLER_PATH = r'C:\poppler\poppler-24.08.0\Library\bin'

def pdf_to_base64(pdf_path):
    try:
        images = convert_from_path(pdf_path, dpi=150, poppler_path=POPPLER_PATH)
        if not images: return
        for i, img in enumerate(images[:MAX_PAGES]):
            buffered = io.BytesIO()
            img.save(buffered, format="JPEG")
            img_str = base64.b64encode(buffered.getvalue()).decode('utf-8')
            print(f"---PAGE_START---{img_str}---PAGE_END---")
            sys.stdout.flush() 
    except Exception as e:
        print(f"PYTHON_ERROR: {str(e)}", file=sys.stderr)
        sys.exit(1)

def extract_images_to_folder(pdf_path, output_folder):
    try:
        if not os.path.exists(output_folder):
            os.makedirs(output_folder)

        doc = fitz.open(pdf_path)
        extracted_paths = []

        for page_index in range(min(len(doc), MAX_PAGES)):
            page = doc[page_index]
            image_list = page.get_images(full=True)

            for img_index, img in enumerate(image_list[:MAX_IMAGES_PER_PAGE]):
                xref = img[0]
                base_image = doc.extract_image(xref)
                image_bytes = base_image["image"]
                image_ext = base_image["ext"]

                filename = f"img_p{page_index+1}_{img_index+1}.{image_ext}"
                filepath = os.path.join(output_folder, filename)

                with open(filepath, "wb") as f:
                    f.write(image_bytes)
                
                extracted_paths.append(filepath)
        
        print(f"EXTRACTED_SUCCESS:{','.join(extracted_paths)}")
    
    except Exception as e:
        print(f"PYTHON_ERROR: {str(e)}", file=sys.stderr)
        sys.exit(1)

def extract_text_by_pages(pdf_path):
    try:
        doc = fitz.open(pdf_path)
        for page_num in range(len(doc)):
            page = doc.load_page(page_num)
            text = page.get_text("text")
            print(f"---TEXT_PAGE_START---{page_num + 1}")
            print(text)
            print("---TEXT_PAGE_END---")
            sys.stdout.flush()
    except Exception as e:
        print(f"PYTHON_ERROR: {str(e)}", file=sys.stderr)

if __name__ == "__main__":
    if len(sys.argv) > 2:
        extract_images_to_folder(sys.argv[1], sys.argv[2])
    elif len(sys.argv) > 1:
        pdf_to_base64(sys.argv[1])
