<?php
	include_once("../connections/connection.php");	
	
	if (isset($_POST['save']) && $_FILES['studimage']['size'] > 0)
	{
	$hid = $_POST['hid'];
	$pics = $_POST['studimage'];
	
	
		// check if picture exists in the database
		$rscheck = "SELECT * from schoolassess.signatureac
					WHERE hid = '$hid'";
		$qucheck = mysql_query($rscheck);
		
		
		
          $fileName       = $_FILES['studimage']['name']; // image file name
          $tmpName     = $_FILES['studimage']['tmp_name']; // name of the temporary stored file name
          $fileSize           = $_FILES['studimage']['size']; // size of the uploaded file
          $fileType     = $_FILES['studimage']['type']; // file type
 		
		
		$tmp = $_FILES["studimage"]["tmp_name"];
		$fp = fopen($tmp, 'r');
		$content = fread($fp, filesize($tmp));
        $content = addslashes($content);
        fclose($fp);
 			
			if(mysql_num_rows($qucheck) == 1)
		{
			mysql_query("UPDATE schoolassess.signatureac 
						set  signature = '$content'
						WHERE hid = '$hid'");
			echo "Picture already exists in the database ....";
		}
 		else
		{
         $query = "insert into schoolassess.signatureac 
					(signature)
					values('$content')";
 
          mysql_query($query) or die('Error, query failed');
          $imgid = mysql_insert_id(); 
		  // autoincrement id of the uploaded entry
		}
 
          echo "<br>Image successfully uploaded to database<br>";
          header("Location: head_sig.php");
 
			
	}else die("You have not selected any image");
	
?>

<?php
	
	mysql_close($schoolcon);
	?>	