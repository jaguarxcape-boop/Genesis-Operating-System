<?php
	include_once("../connections/connection.php");
	
	   		
			$sess = trim($_POST['sess']);
			$mk = trim($_POST['mk']);
			$mork = $_POST['morkn'];
			
			
			$ch = mysql_query("SELECT * from schoolassess.mork_headp WHERE session = '$sess' and mk = '$mk'")or die(mysql_error());
			 if(mysql_num_rows($ch) ==1)
					 {
					 	echo " " .$mork . " alread exists <br/>";
					
					 }
					 else
					 {
			$qumk = mysql_query("UPDATE schoolassess.mork_head 
								set session = '$sess', mk = '$mk', mork = '$mork'
								WHERE mid = 1") or die(mysql_error()); 
			$puin  = mysql_query("insert into schoolassess.mork_headp
									(session, mk, mork)
									values('$sess','$mk','$mork')") or die(mysql_error());
					 }
			
		
		echo "update successful";exit;
   mysql_close($schoolcon);
							
	header("Location: change_class_d.php?studid=$studid");
   
   ?>
                     