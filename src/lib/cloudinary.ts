import { v2 as cloudinary } from 'cloudinary';
import { cloudinaryEnv } from '@/lib/env';

// Throws a clear error naming any missing CLOUDINARY_* variable.
cloudinary.config(cloudinaryEnv());

export default cloudinary;