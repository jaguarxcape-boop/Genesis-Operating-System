<?php
include_once("../connections/connection.php");	
	
	if(isset($_POST['send']))
	{
		$evt = $_POST['event'];
		$event = mysql_query("SELECT education, edname from schoolinfo.education where education = '$evt'") or die(mysql_error());
		
			if (mysql_num_rows($event) == 1)
			{
				echo "Record already exist in the database";
			}
			else
			{
				$in = mysql_query("insert into schoolinfo.education 
									(edname) values('$evt')") or die(mysql_error());
			}
	}
	/// get eventory group
	$gt_event = mysql_query("SELECT education, edname from schoolinfo.education");
?>
<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>education</title>


<link rel="stylesheet" type="text/css" href="../style/main.css" />
<link rel="stylesheet" type="text/css" href="../style/login_style.css" />
<link rel="stylesheet" type="text/css" href="../style/css/ui-lightness/jquery-ui-1.8.16.custom.css" />
<script type="text/javascript" src="../script/js/jquery-1.6.2.min.js" ></script>
<script type="text/javascript" src="../script/js/jquery-1.7.min.js" ></script>

<script type="text/javascript" src="../script/js/jquery-ui-1.8.16.custom.min.js" ></script>




</head>

<body>
		
		<div id="container" class=" ui-widget ui-corner-all">
        
		 
                    
                    
                  
                    <div id="content">  <!--begins  content-->
                     
                                <table border="0" id="left_first_table">
                                		
                                		<tr>
                                        
                                        		
                                                
                                                
     
                                                <td class="main_content">
                                                	
                                                    
                                                    <table class="ui-corner-all" border="0" id='mid' style="margin-top:3%;">
                                                    
                                                    		<tr class="me">
                                                    		  <td class="ui-corner-top" colspan="3" style="padding:1%;">EDUCATION LEVEL OF STAFF</td> 
                                               		  </tr>
                                                            <tr>
                                                              <td colspan="3" style="color:#09C; font-weight:bold;">Please enter educational level of staff</td> </tr>
         <form action="" method="post">
           
           <tr>
             <td width="29%" class="gred">Educational level</td> 
             <td colspan="2">
               <input type="text" name="event" size="40" required = "required"/>
              </td></tr>
           <tr id='bgg'><td></td> <td width="33%"></td> <td width="38%"><input type='submit' class="ui-corner-all" id='send' name="send"  value='send'/></td></tr>
         </form>  
         
              <tr  style="background-color:#336; color:#EEE; font-weight:bold; font-size:18px"><td></td> <td colspan="2">Educational Level</td> </tr>
              <?php
			  	$num = 1;
			  	while($qu = mysql_fetch_array($gt_event))
				{
					if($num%2 ==1)
						{
			  ?>
              <tr  style="background-color:#DDD"><td></td> <td colspan="2"><?php echo $qu['edname'];  ?> </td> </tr>
              <?php
						}
						else
						{
			  ?>
              <tr style="background-color:#AAA"><td></td> <td colspan="2"> <?php echo $qu['edname'];  ?> </td> </tr>
                 <?php
						}
						$num++;
				}
				 ?>                        
                                                    </table>
                                                
                                                
                                                
                                                
                                            
   
                                        
                                  </tr>
                      </table>
                                
                                
                                
                                  
                               
          </div><!--ends main content -->
                    
                    
        
        			
                    
                    <div id="footer_top"></div>
                    
        
        
        </div>
			
</body>
</html>