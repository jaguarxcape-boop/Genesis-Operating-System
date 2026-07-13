<?php
include_once("../connections/connection.php");	
	$class = $_POST['class'];
	$studid = $_POST['studid'];
	$subject = $_POST['code'];
	
	
	$ctstud = count($studid);
	
		/// get current session
		$qusession = mysql_query("SELECT session, mk from schoolassess.mork_head");
		$rwsession = mysql_fetch_assoc($qusession);
		$csession = $rwsession['session'];
		
	
		
		for($a = 0; $a < $ctstud; $a ++)
		{
			$instud = $studid[$a];
			$cr_code = $subject[$a];
			
			//echo $insub . "  ". $instud;
	// insert students into assessment table
		$query_p_duplication = mysql_query("SELECT * from schoolassess.mork 
					WHERE studid = '$instud' and session = '$csession' and code ='$cr_code'");
		if(mysql_num_rows($query_p_duplication) ==1)
		{
			echo "Student with id " . $instud . " assessment has already been added";
		}
		else
		{
	
	$quassessment = mysql_query("insert into schoolassess.mork
								(studid, session, code,cid)
								values('$instud','$csession','$cr_code','$class')") or die(mysql_error());
		}
		}
	
	

	echo "Students subjects added successfully";
	
	function preventDuplication()
	{
		
		
	}

?><?php
	
	mysql_close($schoolcon);
	?>	